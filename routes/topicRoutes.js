/**
 * routes/topicRoutes.js — /api/topics/*
 *
 * Public:
 *   GET  /                           — paginated list of topics
 *   GET  /:subjectSlug/:topicSlug    — one topic
 *   POST /                           — create topic (public, rate-limited)
 *
 * Admin (X-Admin-Key required):
 *   PUT    /:id                      — update topic
 *   DELETE /:id                      — soft-delete topic
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const adminAuth = require('../middleware/adminAuth');
const publicWriteLimiter = require('../middleware/publicWriteLimiter');

const {
  listTopics,
  getTopic,
  createTopic,
  updateTopic,
  deleteTopic,
} = require('../controllers/topicController');

const router = express.Router();

const createTopicSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  slug: Joi.string()
    .trim()
    .max(100)
    .lowercase()
    .pattern(/^[a-z0-9-]*$/)
    .allow('')
    .optional(),
  subject: Joi.string().trim().max(100).required(),
  description: Joi.string().trim().max(500).allow('').optional(),
  order: Joi.number().integer().min(0).max(9999).optional(),
  isActive: Joi.boolean().optional(),
});

const updateTopicSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150),
  slug: Joi.string()
    .trim()
    .max(100)
    .lowercase()
    .pattern(/^[a-z0-9-]*$/)
    .allow(''),
  description: Joi.string().trim().max(500).allow(''),
  order: Joi.number().integer().min(0).max(9999),
  isActive: Joi.boolean(),
}).min(1);

router.get('/', listTopics);
router.get('/:subjectSlug/:topicSlug', getTopic);

router.post('/', publicWriteLimiter, validate(createTopicSchema, 'body'), createTopic);
router.put('/:id', adminAuth, validate(updateTopicSchema, 'body'), updateTopic);
router.delete('/:id', adminAuth, deleteTopic);

module.exports = router;
