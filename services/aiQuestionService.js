/**
 * services/aiQuestionService.js
 * ---------------------------------------------------------------------------
 * Orchestrates AI question generation end to end:
 *
 *   1. Resolve the subject (must exist) and topic (auto-created if missing).
 *   2. Check the in-memory generation cache.
 *   3. Call Gemini with the structured prompt and response schema.
 *   4. Parse the response (with fence stripping and repair).
 *   5. Validate each question; reject anything malformed.
 *   6. Detect exact and near duplicates.
 *   7. Save valid questions with source = 'ai' and verified = false.
 *   8. Write an AIGeneration audit record.
 *   9. On Gemini failure, optionally fall back to random bank questions.
 *
 * Questions are returned WITHOUT correctOption / explanation unless
 * includeAnswers is true. The server remains the source of truth for scoring.
 * ---------------------------------------------------------------------------
 */

const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const AIGeneration = require('../models/AIGeneration');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const { generateJson } = require('./geminiClient');
const {
  SYSTEM_INSTRUCTION,
  QUESTION_ARRAY_SCHEMA,
  buildQuestionPrompt,
} = require('./promptBuilder');
const { parseJson } = require('./responseParser');
const { validateQuestion } = require('./questionValidator');
const { computeQuestionHash } = require('../utils/questionHash');
const { findDuplicate } = require('./duplicateDetector');
const cache = require('./generationCache');

const MAX_COUNT = 20;

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function titleCaseSlug(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function sanitizeForClient(question, includeAnswers) {
  const output = {
    _id: question._id,
    stem: question.stem,
    options: question.options,
    difficulty: question.difficulty,
    questionType: question.questionType,
    subject: question.subject,
    topic: question.topic,
    tags: question.tags,
    source: question.source,
    verified: question.verified,
  };

  if (includeAnswers) {
    output.correctOption = question.correctOption;
    output.explanation = question.explanation;
    if (question.explanationPerOption) {
      output.explanationPerOption = question.explanationPerOption;
    }
  }

  return output;
}

async function resolveSubjectAndTopic({ subject, topic, topicName }) {
  const subjectDoc = await Subject.findOne({ slug: subject, isActive: true }).lean();
  if (!subjectDoc) {
    throw ApiError.notFound(
      `Unknown subject "${subject}". Use an existing subject slug.`,
      'UNKNOWN_SUBJECT'
    );
  }

  const topicSlug = slugify(topic);
  if (!topicSlug) throw ApiError.badRequest('A valid topic is required.');

  let topicDoc = await Topic.findOne({
    subject: subjectDoc._id,
    slug: topicSlug,
    isActive: true,
  }).lean();

  if (!topicDoc) {
    const created = await Topic.create({
      name: topicName || titleCaseSlug(topicSlug),
      slug: topicSlug,
      subject: subjectDoc._id,
      order: 999,
      isActive: true,
    });
    topicDoc = created.toObject();
  }

  return { subjectDoc, topicDoc };
}

async function recordGeneration(record) {
  try {
    await AIGeneration.create(record);
  } catch (err) {
    console.error('[ai] Failed to write AIGeneration audit record:', err.message);
  }
}

function isAiUnavailable(error) {
  return (
    error instanceof ApiError &&
    [
      'AI_UNAVAILABLE',
      'AI_QUOTA_EXCEEDED',
      'AI_DISABLED',
      'AI_INVALID_RESPONSE',
      'AI_REQUEST_REJECTED',
    ].includes(error.code)
  );
}

async function sampleFromBank({
  subjectId,
  topicId,
  difficulty,
  questionType,
  count,
  includeAnswers,
}) {
  const match = { isActive: true, subject: subjectId, topic: topicId };
  if (difficulty && difficulty !== 'mixed') match.difficulty = difficulty;
  if (questionType) match.questionType = questionType;

  const project = {
    stem: 1,
    options: 1,
    difficulty: 1,
    questionType: 1,
    subject: 1,
    topic: 1,
    tags: 1,
    source: 1,
    verified: 1,
  };

  if (includeAnswers) {
    project.correctOption = 1;
    project.explanation = 1;
    project.explanationPerOption = 1;
  }

  return Question.aggregate([
    { $match: match },
    { $sample: { size: count } },
    { $project: project },
  ]);
}

async function generateQuestions(params = {}) {
  const {
    subject,
    topic,
    topicName,
    difficulty = 'intermediate',
    questionType = 'mcq',
    count = 5,
    includeAnswers = false,
    bypassCache = false,
    fallbackToBank = true,
  } = params;

  const requestedCount = Math.min(MAX_COUNT, Math.max(1, Number(count) || 5));
  const { subjectDoc, topicDoc } = await resolveSubjectAndTopic({ subject, topic, topicName });

  const cacheKey = cache.keyFor({
    subject: subjectDoc.slug,
    topic: topicDoc.slug,
    difficulty,
    questionType,
    count: requestedCount,
  });

  if (!bypassCache && !env.isTest) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        questions: cached.questions.map((question) => sanitizeForClient(question, includeAnswers)),
        meta: { ...cached.meta, cached: true },
      };
    }
  }

  const startedAt = Date.now();
  let generation;

  try {
    const prompt = buildQuestionPrompt({
      subjectName: subjectDoc.name,
      topicName: topicDoc.name,
      difficulty,
      questionType,
      count: requestedCount,
    });

    generation = await generateJson({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION,
      responseSchema: QUESTION_ARRAY_SCHEMA,
      temperature: 0.85,
      maxOutputTokens: Math.min(8192, 500 + requestedCount * 450),
    });
  } catch (error) {
    await recordGeneration({
      model: env.gemini.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        questionType,
        count: requestedCount,
      },
      status: 'failed',
      responseTimeMs: Date.now() - startedAt,
      error: String(error.message || error).slice(0, 1000),
    });

    if (fallbackToBank && isAiUnavailable(error)) {
      try {
        const bank = await sampleFromBank({
          subjectId: subjectDoc._id,
          topicId: topicDoc._id,
          difficulty,
          questionType,
          count: requestedCount,
          includeAnswers,
        });

        if (bank.length > 0) {
          return {
            questions: bank.map((question) => sanitizeForClient(question, includeAnswers)),
            meta: {
              requested: requestedCount,
              generated: bank.length,
              rejected: 0,
              duplicates: 0,
              cached: false,
              fallback: true,
              fallbackReason: error.code || 'AI_UNAVAILABLE',
              model: null,
              tokens: null,
            },
          };
        }
      } catch (bankError) {
        console.error('[ai] Fallback bank query failed:', bankError.message);
      }
    }

    throw error;
  }

  let parsed;
  try {
    parsed = parseJson(generation.text);
  } catch (parseError) {
    await recordGeneration({
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        questionType,
        count: requestedCount,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: parseError.message,
    });
    throw parseError;
  }

  const rawQuestions = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed && parsed.questions)
      ? parsed.questions
      : null;

  if (!rawQuestions) {
    await recordGeneration({
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        questionType,
        count: requestedCount,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: 'Gemini response was not a JSON array',
    });

    throw new ApiError(
      502,
      'AI_INVALID_RESPONSE',
      'Gemini did not return a JSON array of questions.'
    );
  }

  const requestedDifficulty = difficulty === 'mixed' ? undefined : difficulty;
  const validQuestions = [];
  const outcomes = [];

  for (const raw of rawQuestions.slice(0, requestedCount * 2)) {
    const validation = validateQuestion(raw, {
      difficulty: requestedDifficulty,
      questionType,
    });

    if (!validation.valid) {
      outcomes.push({
        status: 'rejected',
        reason: validation.errors.join('; ').slice(0, 500),
      });
    } else {
      validQuestions.push(validation.normalized);
    }
  }

  if (validQuestions.length === 0) {
    await recordGeneration({
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        questionType,
        count: requestedCount,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      questionsGenerated: outcomes,
      error: 'No valid questions after validation',
    });

    throw new ApiError(
      502,
      'AI_NO_VALID_QUESTIONS',
      'Gemini returned questions that failed validation. Please try again.'
    );
  }

  const existingHashes = new Set();
  const savedQuestions = [];

  for (const candidate of validQuestions) {
    const hash = computeQuestionHash(candidate.stem, candidate.options);

    const duplicate = await findDuplicate({
      hash,
      stem: candidate.stem,
      subjectId: subjectDoc._id,
      existingHashes,
    });

    if (duplicate.duplicate) {
      outcomes.push({
        status: 'duplicate',
        reason: duplicate.reason,
        questionId: duplicate.questionId,
      });
      continue;
    }

    existingHashes.add(hash);

    try {
      const doc = new Question({
        stem: candidate.stem,
        options: candidate.options,
        correctOption: candidate.correctOption,
        explanation: candidate.explanation,
        explanationPerOption: candidate.explanationPerOption,
        guideline: candidate.guideline || '',
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty: candidate.difficulty,
        questionType: candidate.questionType,
        tags: candidate.tags,
        source: 'ai',
        verified: false,
        duplicateHash: hash,
      });

      await doc.save();
      savedQuestions.push(doc.toObject());
      outcomes.push({ status: 'saved', questionId: doc._id });
    } catch (saveError) {
      if (saveError.code === 11000) {
        outcomes.push({ status: 'duplicate', reason: 'duplicate-hash-index' });
      } else {
        outcomes.push({
          status: 'rejected',
          reason: String(saveError.message).slice(0, 500),
        });
      }
    }
  }

  const rejected = outcomes.filter((outcome) => outcome.status === 'rejected').length;
  const duplicates = outcomes.filter((outcome) => outcome.status === 'duplicate').length;

  await recordGeneration({
    model: generation.model,
    requestParams: {
      subject: subjectDoc._id,
      topic: topicDoc._id,
      difficulty,
      questionType,
      count: requestedCount,
    },
    status: savedQuestions.length > 0 ? 'success' : 'failed',
    tokensUsed: generation.tokens,
    responseTimeMs: generation.responseTimeMs,
    questionsGenerated: outcomes,
    error: savedQuestions.length > 0 ? '' : 'All generated questions were rejected or duplicates',
  });

  const meta = {
    requested: requestedCount,
    generated: savedQuestions.length,
    rejected,
    duplicates,
    cached: false,
    fallback: false,
    model: generation.model,
    tokens: generation.tokens,
  };

  if (savedQuestions.length > 0) {
    cache.set(cacheKey, { questions: savedQuestions, meta });
  }

  return {
    questions: savedQuestions.map((question) => sanitizeForClient(question, includeAnswers)),
    meta,
  };
}

module.exports = { generateQuestions };
