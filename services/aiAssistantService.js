/**
 * services/aiAssistantService.js
 * ---------------------------------------------------------------------------
 * Orchestrates POST /api/ai/ask — the revision assistant endpoint.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');
const AIGeneration = require('../models/AIGeneration');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const { generateJson } = require('./geminiClient');
const {
  SYSTEM_INSTRUCTION_ASSISTANT,
  ASSISTANT_ANSWER_SCHEMA,
  buildAssistantPrompt,
} = require('./promptBuilder');
const { parseJson } = require('./responseParser');
const cache = require('./generationCache');

const MIN_QUESTION_LEN = 5;
const MAX_QUESTION_LEN = 1000;
const MIN_ANSWER_LEN = 100;
const MAX_ANSWER_LEN = 12000;
const MAX_KEY_POINTS = 10;
const MAX_RELATED_TOPICS = 8;

function hashQuestion(question, style) {
  return crypto
    .createHash('sha256')
    .update(question.trim().toLowerCase() + '|' + (style || 'standard'))
    .digest('hex')
    .slice(0, 16);
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateAssistantAnswer(raw) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['assistant answer must be an object'] };
  }

  const answer = cleanString(raw.answer);
  if (answer.length < MIN_ANSWER_LEN) errors.push('answer must be at least 100 characters');
  if (answer.length > MAX_ANSWER_LEN) errors.push('answer must be at most 12000 characters');

  const rawKeyPoints = Array.isArray(raw.keyPoints) ? raw.keyPoints : [];
  const keyPoints = rawKeyPoints
    .map(cleanString)
    .filter(Boolean)
    .slice(0, MAX_KEY_POINTS)
    .map((kp) => kp.slice(0, 400));

  if (keyPoints.length < 1) errors.push('at least one key point is required');

  const rawRelated = Array.isArray(raw.relatedTopics) ? raw.relatedTopics : [];
  const relatedTopics = rawRelated
    .map(cleanString)
    .filter(Boolean)
    .slice(0, MAX_RELATED_TOPICS)
    .map((rt) => rt.slice(0, 120));

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    normalized: { answer, keyPoints, relatedTopics },
  };
}

async function recordGeneration(record) {
  try {
    await AIGeneration.create(record);
  } catch (err) {
    console.error('[ai-assistant] Failed to write AIGeneration record:', err.message);
  }
}

async function askQuestion(params = {}) {
  const { question, style = 'standard', subjectHint = '', bypassCache = false } = params;

  const cleanQuestion = cleanString(question);
  if (cleanQuestion.length < MIN_QUESTION_LEN) {
    throw ApiError.badRequest(
      `Question must be at least ${MIN_QUESTION_LEN} characters.`,
      'INVALID_QUESTION'
    );
  }
  if (cleanQuestion.length > MAX_QUESTION_LEN) {
    throw ApiError.badRequest(
      `Question must be at most ${MAX_QUESTION_LEN} characters.`,
      'INVALID_QUESTION'
    );
  }

  const allowedStyles = ['standard', 'concise', 'detailed', 'exam-focused'];
  const cleanStyle = allowedStyles.includes(style) ? style : 'standard';

  const qHash = hashQuestion(cleanQuestion, cleanStyle);
  const cacheKey = 'ask|' + qHash;

  if (!env.isTest && !bypassCache) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        answer: cached.answer,
        keyPoints: cached.keyPoints,
        relatedTopics: cached.relatedTopics,
        meta: { ...cached.meta, cached: true },
      };
    }
  }

  const startedAt = Date.now();
  let generation;

  try {
    const prompt = buildAssistantPrompt({
      question: cleanQuestion,
      style: cleanStyle,
      subjectHint: cleanString(subjectHint),
    });

    generation = await generateJson({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION_ASSISTANT,
      responseSchema: ASSISTANT_ANSWER_SCHEMA,
      temperature: 0.6,
      maxOutputTokens: 4096,
    });
  } catch (error) {
    await recordGeneration({
      contentType: 'assistant-answer',
      promptHash: qHash,
      model: env.gemini.model,
      requestParams: { count: 1 },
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
      contentType: 'assistant-answer',
      promptHash: qHash,
      model: generation.model,
      requestParams: { count: 1 },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: parseError.message,
    });
    throw parseError;
  }

  const validation = validateAssistantAnswer(parsed);
  if (!validation.valid) {
    await recordGeneration({
      contentType: 'assistant-answer',
      promptHash: qHash,
      model: generation.model,
      requestParams: { count: 1 },
      status: 'failed',
      tokensUsed: generation.tokens,
      responseTimeMs: generation.responseTimeMs,
      error: `Validation failed: ${validation.errors.join('; ')}`.slice(0, 1000),
    });
    throw new ApiError(
      502,
      'AI_NO_VALID_ANSWER',
      'Gemini returned an answer that failed validation. Please rephrase and try again.'
    );
  }

  const { answer, keyPoints, relatedTopics } = validation.normalized;

  await recordGeneration({
    contentType: 'assistant-answer',
    promptHash: qHash,
    model: generation.model,
    requestParams: { count: 1 },
    status: 'success',
    tokensUsed: generation.tokens,
    responseTimeMs: generation.responseTimeMs,
  });

  const meta = {
    model: generation.model,
    tokens: generation.tokens,
    cached: false,
  };

  cache.set(cacheKey, { answer, keyPoints, relatedTopics, meta });

  return { answer, keyPoints, relatedTopics, meta };
}

module.exports = { askQuestion, validateAssistantAnswer };
