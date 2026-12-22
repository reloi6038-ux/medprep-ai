/**
 * routes/subjectRoutes.js — /api/subjects/*
 *
 * Public:
 *   GET  /                 — list subjects
 *   GET  /:slug            — one subject with topics
 *   GET  /:slug/topics     — topic list for a subject
 *   POST /                 — create subject (public, rate-limited)
 *
 * Admin (X-Admin-Key required):
 *   PUT    /:id            — update subject
 *   DELETE /:id            — soft-delete subject
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const adminAuth = require('../middleware/adminAuth');
const publicWriteLimiter = require('../middleware/publicWriteLimiter');

const {
  listSubjects,
  getSubjectBySlug,
  listTopicsBySubject,
  createSubject,
  updateSubject,
  deleteSubject,
} = require('../controllers/subjectController');

const router = express.Router();

const CATEGORIES = [
  'basic-sciences',
  'clinical-medicine',
  'surgical-sciences',
  'other-disciplines',
];

const createSubjectSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  slug: Joi.string()
    .trim()
    .max(80)
    .lowercase()
    .pattern(/^[a-z0-9-]*$/)
    .allow('')
    .optional(),
  category: Joi.string()
    .valid(...CATEGORIES)
    .required(),
  description: Joi.string().trim().max(1000).allow('').optional(),
  icon: Joi.string().trim().max(50).optional(),
  color: Joi.string().trim().max(20).optional(),
  order: Joi.number().integer().min(0).max(9999).optional(),
  isActive: Joi.boolean().optional(),
});

const updateSubjectSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120),
  slug: Joi.string()
    .trim()
    .max(80)
    .lowercase()
    .pattern(/^[a-z0-9-]*$/)
    .allow(''),
  category: Joi.string().valid(...CATEGORIES),
  description: Joi.string().trim().max(1000).allow(''),
  icon: Joi.string().trim().max(50),
  color: Joi.string().trim().max(20),
  order: Joi.number().integer().min(0).max(9999),
  isActive: Joi.boolean(),
}).min(1);

router.get('/', listSubjects);
router.get('/:slug', getSubjectBySlug);
router.get('/:slug/topics', listTopicsBySubject);

router.post('/', publicWriteLimiter, validate(createSubjectSchema, 'body'), createSubject);
router.put('/:id', adminAuth, validate(updateSubjectSchema, 'body'), updateSubject);
router.delete('/:id', adminAuth, deleteSubject);

module.exports = router;
