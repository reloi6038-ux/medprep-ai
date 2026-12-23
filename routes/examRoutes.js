/**
 * routes/examRoutes.js
 * ---------------------------------------------------------------------------
 * Mounted at /api/exams in app.js.
 *
 * Route order matters: static paths (/history, /mistakes) MUST come before
 * parameterised paths (/:id) or Express matches them as IDs and returns 404.
 *
 *   POST /api/exams                  → create session
 *   GET  /api/exams/history          → paginated session list
 *   GET  /api/exams/mistakes         → cross-session mistake review
 *   GET  /api/exams/:id/results      → detailed results for one session
 *   GET  /api/exams/:id              → session state (auto-finalizes on expiry)
 *   PUT  /api/exams/:id/answer       → autosave one answer
 *   POST /api/exams/:id/submit       → finalize + score
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const {
  createSession,
  getSession,
  saveAnswer,
  submitSession,
  getResults,
  listHistory,
  getMistakes,
  listInProgress,
} = require('../controllers/examController');

const router = express.Router();

const createSessionSchema = Joi.object({
  mode: Joi.string().valid('practice', 'exam').required(),
  subject: Joi.alternatives().try(Joi.string().trim().max(150), Joi.string().length(24)).optional(),
  topic: Joi.alternatives().try(Joi.string().trim().max(150), Joi.string().length(24)).optional(),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced', 'mixed').default('mixed'),
  questionType: Joi.string()
    .valid('mcq', 'clinical-case', 'surgical-scenario', 'mixed')
    .default('mixed'),
  count: Joi.number().integer().min(1).max(200).default(10),
  durationMinutes: Joi.number().integer().min(1).max(600).when('mode', {
    is: 'exam',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  questionIds: Joi.array().items(Joi.string().length(24)).max(200).optional(),
});

const answerSchema = Joi.object({
  questionId: Joi.string().trim().required(),
  selected: Joi.string().valid('A', 'B', 'C', 'D').allow(null).optional(),
  flagged: Joi.boolean().optional(),
});

const historyQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const mistakesQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

router.post('/', validate(createSessionSchema, 'body'), createSession);
router.get('/history', validate(historyQuerySchema, 'query'), listHistory);
router.get('/mistakes', validate(mistakesQuerySchema, 'query'), getMistakes);
router.get('/in-progress', listInProgress);
router.get('/:id/results', getResults);
router.get('/:id', getSession);
router.put('/:id/answer', validate(answerSchema, 'body'), saveAnswer);
router.post('/:id/submit', submitSession);

module.exports = router;
