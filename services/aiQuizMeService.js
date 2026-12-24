/**
 * services/aiQuizMeService.js
 * ---------------------------------------------------------------------------
 * Generates inline MCQ quizzes from a specific medical question.
 *
 * Unlike aiQuestionService.generateQuestions, this service:
 *   - Does NOT save to the database (inline-only)
 *   - Does NOT require subject/topic (question itself provides context)
 *   - Returns validated questions with answers included (for inline feedback)
 *
 * Used by POST /api/ai/quiz-me — the "Quiz me on this" button on assistant
 * answers.
 * ---------------------------------------------------------------------------
 */

const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const { generateJson } = require('./geminiClient');
const {
  SYSTEM_INSTRUCTION_QUIZ_ME,
  QUESTION_ARRAY_SCHEMA,
  buildQuizMePrompt,
} = require('./promptBuilder');
const { parseJson } = require('./responseParser');
const { validateQuestion } = require('./questionValidator');

const MIN_QUESTION_LEN = 5;
const MAX_QUESTION_LEN = 1000;
const MAX_COUNT = 10;
const DEFAULT_COUNT = 3;

async function quizMe(params = {}) {
  const { question, count = DEFAULT_COUNT } = params;

  const cleanQuestion = String(question || '').trim();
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

  const countNum = Math.min(MAX_COUNT, Math.max(1, parseInt(count, 10) || DEFAULT_COUNT));

  const startedAt = Date.now();
  let generation;

  try {
    const prompt = buildQuizMePrompt({ question: cleanQuestion, count: countNum });
    generation = await generateJson({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION_QUIZ_ME,
      responseSchema: QUESTION_ARRAY_SCHEMA,
      temperature: 0.7,
      maxOutputTokens: Math.min(8192, 500 + countNum * 450),
    });
  } catch (error) {
    // Deliberately do not write an AIGeneration audit record — this is a
    // lightweight inline quiz and should not pollute analytics.
    throw error;
  }

  let parsed;
  try {
    parsed = parseJson(generation.text);
  } catch (parseError) {
    throw parseError;
  }

  const rawQuestions = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed && parsed.questions)
      ? parsed.questions
      : null;

  if (!rawQuestions) {
    throw new ApiError(
      502,
      'AI_INVALID_RESPONSE',
      'Gemini did not return a JSON array of questions.'
    );
  }

  const validQuestions = [];

  for (const raw of rawQuestions.slice(0, countNum * 2)) {
    const validation = validateQuestion(raw, {
      difficulty: 'intermediate',
      questionType: 'mcq',
    });
    if (validation.valid) {
      validQuestions.push(validation.normalized);
    }
    if (validQuestions.length >= countNum) break;
  }

  if (validQuestions.length === 0) {
    throw new ApiError(
      502,
      'AI_NO_VALID_QUESTIONS',
      'Gemini returned questions that failed validation. Please try again.'
    );
  }

  return {
    questions: validQuestions.map((q, index) => ({
      index,
      stem: q.stem,
      options: q.options,
      correctOption: q.correctOption,
      explanation: q.explanation,
      difficulty: q.difficulty,
    })),
    meta: {
      requested: countNum,
      generated: validQuestions.length,
      model: generation.model,
      tokens: generation.tokens,
    },
  };
}

module.exports = { quizMe };
