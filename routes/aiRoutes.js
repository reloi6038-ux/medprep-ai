/**
 * routes/aiRoutes.js
 * ---------------------------------------------------------------------------
 * Mounted at /api/ai in app.js.
 *
 *   POST /api/ai/questions/generate        → MCQ generation
 *   POST /api/ai/revision-notes/generate   → revision note generation
 *   POST /api/ai/flashcards/generate       → flashcard generation
 *   POST /api/ai/ask                       → revision assistant Q&A
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const aiRateLimiter = require('../middleware/aiRateLimiter');
const {
  generateQuestions,
  generateRevisionNote,
  generateFlashcards,
  askAssistant,
  quizMe,
} = require('../controllers/aiController');

const router = express.Router();

router.use(aiRateLimiter);

const generateQuestionsSchema = Joi.object({
  subject: Joi.string().trim().max(150).required(),
  topic: Joi.string().trim().max(150).required(),
  topicName: Joi.string().trim().max(150).optional(),
  difficulty: Joi.string()
    .valid('beginner', 'intermediate', 'advanced', 'mixed')
    .default('intermediate'),
  questionType: Joi.string().valid('mcq', 'clinical-case', 'surgical-scenario').default('mcq'),
  count: Joi.number().integer().min(1).max(20).default(5),
  includeAnswers: Joi.boolean().default(false),
  bypassCache: Joi.boolean().default(false),
  fallbackToBank: Joi.boolean().default(true),
});

const generateRevisionNoteSchema = Joi.object({
  subject: Joi.string().trim().max(150).required(),
  topic: Joi.string().trim().max(150).required(),
  topicName: Joi.string().trim().max(150).optional(),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced').default('intermediate'),
  style: Joi.string().valid('standard', 'concise', 'detailed', 'exam-focused').default('standard'),
  wordCount: Joi.number().integer().min(400).max(4000).default(800),
  bypassCache: Joi.boolean().default(false),
});

const generateFlashcardsSchema = Joi.object({
  subject: Joi.string().trim().max(150).required(),
  topic: Joi.string().trim().max(150).required(),
  topicName: Joi.string().trim().max(150).optional(),
  difficulty: Joi.string()
    .valid('beginner', 'intermediate', 'advanced', 'mixed')
    .default('intermediate'),
  count: Joi.number().integer().min(1).max(50).default(10),
  bypassCache: Joi.boolean().default(false),
});

const askAssistantSchema = Joi.object({
  question: Joi.string().trim().min(5).max(1000).required(),
  style: Joi.string().valid('standard', 'concise', 'detailed', 'exam-focused').default('standard'),
  subjectHint: Joi.string().trim().max(150).allow('').optional(),
  bypassCache: Joi.boolean().default(false),
});

router.post('/questions/generate', validate(generateQuestionsSchema, 'body'), generateQuestions);
router.post(
  '/revision-notes/generate',
  validate(generateRevisionNoteSchema, 'body'),
  generateRevisionNote
);
router.post('/flashcards/generate', validate(generateFlashcardsSchema, 'body'), generateFlashcards);
router.post('/ask', validate(askAssistantSchema, 'body'), askAssistant);

const quizMeSchema = Joi.object({
  question: Joi.string().trim().min(5).max(1000).required(),
  count: Joi.number().integer().min(1).max(10).default(3),
});

router.post('/quiz-me', validate(quizMeSchema, 'body'), quizMe);

module.exports = router;
