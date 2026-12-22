/**
 * services/aiRevisionService.js
 * ---------------------------------------------------------------------------
 * Orchestrates AI generation for revision notes and flashcards. Follows the
 * same pipeline as aiQuestionService:
 *
 *   1. Resolve subject (must exist) and topic (auto-created if missing).
 *   2. Cache check.
 *   3. Call Gemini with the structured schema.
 *   4. Parse JSON.
 *   5. Validate each item.
 *   6. Save valid items (with slug / within-batch deduplication).
 *   7. Write an AIGeneration audit record with contentType set correctly.
 * ---------------------------------------------------------------------------
 */

const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const RevisionNote = require('../models/RevisionNote');
const Flashcard = require('../models/Flashcard');
const AIGeneration = require('../models/AIGeneration');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const { generateJson } = require('./geminiClient');
const {
  SYSTEM_INSTRUCTION_REVISION,
  REVISION_NOTE_SCHEMA,
  buildRevisionNotePrompt,
  SYSTEM_INSTRUCTION_FLASHCARDS,
  FLASHCARD_ARRAY_SCHEMA,
  buildFlashcardsPrompt,
} = require('./promptBuilder');
const { parseJson } = require('./responseParser');
const { validateRevisionNote } = require('./revisionNoteValidator');
const { validateFlashcard } = require('./flashcardValidator');
const cache = require('./generationCache');

const MAX_FLASHCARDS = 50;
const MAX_NOTE_WORDS = 4000;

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

function flashcardFingerprint(front, back) {
  return (
    String(front).toLowerCase().replace(/\s+/g, ' ').trim() +
    '|' +
    String(back).toLowerCase().replace(/\s+/g, ' ').trim()
  );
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

// ---------------------------------------------------------------------------
// Revision note generation
// ---------------------------------------------------------------------------

async function generateRevisionNote(params = {}) {
  const {
    subject,
    topic,
    topicName,
    difficulty = 'intermediate',
    style = 'standard',
    wordCount = 800,
    bypassCache = false,
  } = params;

  const { subjectDoc, topicDoc } = await resolveSubjectAndTopic({ subject, topic, topicName });
  const targetWords = Math.min(MAX_NOTE_WORDS, Math.max(400, parseInt(wordCount, 10) || 800));

  const cacheKey = `note|${subjectDoc.slug}|${topicDoc.slug}|${difficulty}|${style}|${targetWords}`;

  if (!bypassCache && !env.isTest) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        note: cached.note,
        meta: { ...cached.meta, cached: true },
      };
    }
  }

  const startedAt = Date.now();
  let generation;

  try {
    const prompt = buildRevisionNotePrompt({
      subjectName: subjectDoc.name,
      topicName: topicDoc.name,
      difficulty,
      style,
      wordCount: targetWords,
    });

    generation = await generateJson({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION_REVISION,
      responseSchema: REVISION_NOTE_SCHEMA,
      temperature: 0.7,
      maxOutputTokens: 8192,
    });
  } catch (error) {
    await recordGeneration({
      contentType: 'revision-note',
      model: env.gemini.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: 1,
      },
      status: 'failed',
      responseTimeMs: Date.now() - startedAt,
      error: String(error.message || error).slice(0, 1000),
    });
    throw error;
  }

  let parsed;
  try {
    parsed = parseJson(generation.text);
  } catch (parseError) {
    await recordGeneration({
      contentType: 'revision-note',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: 1,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: parseError.message,
    });
    throw parseError;
  }

  const validation = validateRevisionNote(parsed);
  if (!validation.valid) {
    await recordGeneration({
      contentType: 'revision-note',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: 1,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: `Validation failed: ${validation.errors.join('; ')}`.slice(0, 1000),
    });
    throw new ApiError(
      502,
      'AI_NO_VALID_NOTE',
      'Gemini returned a note that failed validation. Please try again.'
    );
  }

  const { title, content, summary, keyPoints } = validation.normalized;
  const baseSlug = slugify(title) || `note-${Date.now()}`;

  // If a note with this slug already exists, return it instead of creating a duplicate
  const existing = await RevisionNote.findOne({ slug: baseSlug }).lean();
  if (existing) {
    await recordGeneration({
      contentType: 'revision-note',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: 1,
      },
      status: 'success',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      questionsGenerated: [{ questionId: existing._id, status: 'existing' }],
    });

    const populated = await RevisionNote.findById(existing._id)
      .populate('subject', 'name slug')
      .populate('topic', 'name slug')
      .lean();

    const meta = {
      model: generation.model,
      tokens: generation.tokens,
      cached: false,
      existingNote: true,
    };
    cache.set(cacheKey, { note: populated, meta });
    return { note: populated, meta };
  }

  const doc = await RevisionNote.create({
    title,
    slug: baseSlug,
    subject: subjectDoc._id,
    topic: topicDoc._id,
    summary,
    content,
    keyPoints,
    source: 'ai',
    verified: false,
  });

  await recordGeneration({
    contentType: 'revision-note',
    model: generation.model,
    requestParams: {
      subject: subjectDoc._id,
      topic: topicDoc._id,
      difficulty,
      count: 1,
    },
    status: 'success',
    tokensUsed: generation.tokens,
    responseTimeMs: generation.responseTimeMs,
    questionsGenerated: [{ questionId: doc._id, status: 'saved' }],
  });

  const populated = await RevisionNote.findById(doc._id)
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();

  const meta = {
    model: generation.model,
    tokens: generation.tokens,
    cached: false,
    existingNote: false,
  };
  cache.set(cacheKey, { note: populated, meta });
  return { note: populated, meta };
}

// ---------------------------------------------------------------------------
// Flashcards generation
// ---------------------------------------------------------------------------

async function generateFlashcards(params = {}) {
  const {
    subject,
    topic,
    topicName,
    difficulty = 'intermediate',
    count = 10,
    bypassCache = false,
  } = params;

  const requestedCount = Math.min(MAX_FLASHCARDS, Math.max(1, parseInt(count, 10) || 10));
  const { subjectDoc, topicDoc } = await resolveSubjectAndTopic({ subject, topic, topicName });

  const cacheKey = `flashcard|${subjectDoc.slug}|${topicDoc.slug}|${difficulty}|${requestedCount}`;

  if (!bypassCache && !env.isTest) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        flashcards: cached.flashcards,
        meta: { ...cached.meta, cached: true },
      };
    }
  }

  const startedAt = Date.now();
  let generation;

  try {
    const prompt = buildFlashcardsPrompt({
      subjectName: subjectDoc.name,
      topicName: topicDoc.name,
      difficulty,
      count: requestedCount,
    });

    generation = await generateJson({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION_FLASHCARDS,
      responseSchema: FLASHCARD_ARRAY_SCHEMA,
      temperature: 0.75,
      maxOutputTokens: Math.min(8192, 500 + requestedCount * 250),
    });
  } catch (error) {
    await recordGeneration({
      contentType: 'flashcard',
      model: env.gemini.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: requestedCount,
      },
      status: 'failed',
      responseTimeMs: Date.now() - startedAt,
      error: String(error.message || error).slice(0, 1000),
    });
    throw error;
  }

  let parsed;
  try {
    parsed = parseJson(generation.text);
  } catch (parseError) {
    await recordGeneration({
      contentType: 'flashcard',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: requestedCount,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: parseError.message,
    });
    throw parseError;
  }

  const rawCards = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed && parsed.flashcards)
      ? parsed.flashcards
      : null;

  if (!rawCards) {
    await recordGeneration({
      contentType: 'flashcard',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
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
      'Gemini did not return a JSON array of flashcards.'
    );
  }

  const requestedDifficulty = difficulty === 'mixed' ? undefined : difficulty;
  const validCards = [];
  const outcomes = [];

  for (const raw of rawCards.slice(0, requestedCount * 2)) {
    const validation = validateFlashcard(raw, { difficulty: requestedDifficulty });
    if (!validation.valid) {
      outcomes.push({ status: 'rejected', reason: validation.errors.join('; ').slice(0, 500) });
    } else {
      validCards.push(validation.normalized);
    }
  }

  if (validCards.length === 0) {
    await recordGeneration({
      contentType: 'flashcard',
      model: generation.model,
      requestParams: {
        subject: subjectDoc._id,
        topic: topicDoc._id,
        difficulty,
        count: requestedCount,
      },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      questionsGenerated: outcomes,
      error: 'No valid flashcards after validation',
    });
    throw new ApiError(
      502,
      'AI_NO_VALID_FLASHCARDS',
      'Gemini returned flashcards that failed validation. Please try again.'
    );
  }

  const seenFingerprints = new Set();
  const savedCards = [];

  for (const candidate of validCards) {
    const fp = flashcardFingerprint(candidate.front, candidate.back);
    if (seenFingerprints.has(fp)) {
      outcomes.push({ status: 'duplicate', reason: 'duplicate-within-batch' });
      continue;
    }
    seenFingerprints.add(fp);

    try {
      const doc = await Flashcard.create({
        front: candidate.front,
        back: candidate.back,
        difficulty: candidate.difficulty,
        tags: candidate.tags,
        subject: subjectDoc._id,
        topic: topicDoc._id,
        source: 'ai',
        verified: false,
      });
      savedCards.push(doc.toObject());
      outcomes.push({ status: 'saved', questionId: doc._id });
    } catch (saveError) {
      outcomes.push({
        status: 'rejected',
        reason: String(saveError.message).slice(0, 500),
      });
    }
  }

  const rejected = outcomes.filter((o) => o.status === 'rejected').length;
  const duplicates = outcomes.filter((o) => o.status === 'duplicate').length;

  await recordGeneration({
    contentType: 'flashcard',
    model: generation.model,
    requestParams: {
      subject: subjectDoc._id,
      topic: topicDoc._id,
      difficulty,
      count: requestedCount,
    },
    status: savedCards.length > 0 ? 'success' : 'failed',
    tokensUsed: generation.tokens,
    responseTimeMs: generation.responseTimeMs,
    questionsGenerated: outcomes,
    error: savedCards.length > 0 ? '' : 'All generated flashcards were rejected or duplicates',
  });

  const flashcards = await Flashcard.find({ _id: { $in: savedCards.map((c) => c._id) } })
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();

  const meta = {
    requested: requestedCount,
    generated: savedCards.length,
    rejected,
    duplicates,
    cached: false,
    model: generation.model,
    tokens: generation.tokens,
  };

  if (savedCards.length > 0) {
    cache.set(cacheKey, { flashcards, meta });
  }

  return { flashcards, meta };
}

module.exports = { generateRevisionNote, generateFlashcards };
