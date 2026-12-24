/**
 * controllers/aiController.js
 * ---------------------------------------------------------------------------
 * HTTP layer for AI generation endpoints.
 * ---------------------------------------------------------------------------
 */

const asyncHandler = require('../utils/asyncHandler');
const aiQuestionService = require('../services/aiQuestionService');
const aiRevisionService = require('../services/aiRevisionService');
const aiAssistantService = require('../services/aiAssistantService');
const aiQuizMeService = require('../services/aiQuizMeService');

const DISCLAIMER =
  'AI-generated content is for medical education and revision only. Verify against current guidelines and textbooks before clinical use.';

const generateQuestions = asyncHandler(async (req, res) => {
  const result = await aiQuestionService.generateQuestions(req.body);

  res.status(result.meta.fallback ? 200 : 201).json({
    success: true,
    data: result.questions,
    meta: result.meta,
    disclaimer: DISCLAIMER,
  });
});

const generateRevisionNote = asyncHandler(async (req, res) => {
  const result = await aiRevisionService.generateRevisionNote(req.body);

  res.status(201).json({
    success: true,
    data: result.note,
    meta: result.meta,
    disclaimer: DISCLAIMER,
  });
});

const generateFlashcards = asyncHandler(async (req, res) => {
  const result = await aiRevisionService.generateFlashcards(req.body);

  res.status(201).json({
    success: true,
    data: result.flashcards,
    meta: result.meta,
    disclaimer: DISCLAIMER,
  });
});

const askAssistant = asyncHandler(async (req, res) => {
  const result = await aiAssistantService.askQuestion(req.body);

  res.status(201).json({
    success: true,
    data: {
      answer: result.answer,
      keyPoints: result.keyPoints,
      relatedTopics: result.relatedTopics,
    },
    meta: result.meta,
    disclaimer: DISCLAIMER,
  });
});

const quizMe = asyncHandler(async (req, res) => {
  const result = await aiQuizMeService.quizMe(req.body);

  res.status(201).json({
    success: true,
    data: {
      questions: result.questions,
    },
    meta: result.meta,
    disclaimer: DISCLAIMER,
  });
});
module.exports = {
  generateQuestions,
  generateRevisionNote,
  generateFlashcards,
  askAssistant,
  quizMe,
};
