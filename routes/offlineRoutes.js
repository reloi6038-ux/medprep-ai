/**
 * routes/offlineRoutes.js
 * ---------------------------------------------------------------------------
 * Mounted at /api/offline in app.js.
 *
 * Route ordering: /bundle/meta MUST come before /bundle or Express will
 * never reach /meta (it would be shadowed).
 *
 *   GET  /api/offline/bundle          → full bundle
 *   GET  /api/offline/bundle/meta     → lightweight version check
 *   GET  /api/offline/sync            → pull server-side progress
 *   POST /api/offline/sync            → push + merge client progress
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const {
  getBundle,
  getBundleMeta,
  pullProgress,
  pushProgress,
} = require('../controllers/offlineController');

const router = express.Router();

const bundleQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  questionCount: Joi.number().integer().min(1).max(200),
  flashcardCount: Joi.number().integer().min(1).max(200),
  noteCount: Joi.number().integer().min(1).max(30),
});

const bundleMetaQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
});

const sessionSchema = Joi.object({
  sessionId: Joi.string().trim().max(100).required(),
  mode: Joi.string().valid('practice', 'exam').default('practice'),
  status: Joi.string().valid('submitted', 'expired').default('submitted'),
  subjectName: Joi.string().max(200).allow(''),
  subjectSlug: Joi.string().max(150).allow(''),
  topicName: Joi.string().max(200).allow(''),
  topicSlug: Joi.string().max(150).allow(''),
  startedAt: Joi.date().iso(),
  submittedAt: Joi.date().iso(),
  totalQuestions: Joi.number().integer().min(0).max(500),
  correct: Joi.number().integer().min(0).max(500),
  incorrect: Joi.number().integer().min(0).max(500),
  unanswered: Joi.number().integer().min(0).max(500),
  scorePercentage: Joi.number().min(0).max(100),
  isOffline: Joi.boolean(),
});

const mistakeSchema = Joi.object({
  questionId: Joi.string().trim().max(100).required(),
  timesWrong: Joi.number().integer().min(0).max(10000),
  lastWrongAt: Joi.date().iso(),
  lastSelected: Joi.string().max(4).allow(''),
  stem: Joi.string().max(2000).allow(''),
  correctOption: Joi.string().max(4).allow(''),
  explanation: Joi.string().max(4000).allow(''),
  subjectName: Joi.string().max(200).allow(''),
  subjectSlug: Joi.string().max(150).allow(''),
  topicName: Joi.string().max(200).allow(''),
  topicSlug: Joi.string().max(150).allow(''),
});

const preferenceSchema = Joi.object({
  theme: Joi.string().valid('light', 'dark', 'auto'),
  defaultDifficulty: Joi.string().valid('beginner', 'intermediate', 'advanced', 'mixed'),
  defaultQuestionType: Joi.string().valid('mcq', 'clinical-case', 'surgical-scenario', 'mixed'),
  defaultExamDurationMinutes: Joi.number().integer().min(1).max(600),
  dailyChallengeEnabled: Joi.boolean(),
}).unknown(true); // allow future preference keys

const syncPayloadSchema = Joi.object({
  bundleVersion: Joi.string().trim().max(100).allow(''),
  sessions: Joi.array().items(sessionSchema).max(200).default([]),
  mistakes: Joi.array().items(mistakeSchema).max(500).default([]),
  bookmarks: Joi.array().items(Joi.string().trim().max(100)).max(500).default([]),
  preferences: preferenceSchema.optional(),
});

router.get('/bundle/meta', validate(bundleMetaQuerySchema, 'query'), getBundleMeta);
router.get('/bundle', validate(bundleQuerySchema, 'query'), getBundle);

router.get('/sync', pullProgress);
router.post('/sync', validate(syncPayloadSchema, 'body'), pushProgress);

module.exports = router;
