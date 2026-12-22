/**
 * routes/flashcardRoutes.js
 * ---------------------------------------------------------------------------
 * Mounted at /api/flashcards in app.js.
 *
 * Route order matters: /random MUST come before /:id or Express treats
 * "random" as an ObjectId.
 *
 *   GET /api/flashcards          → paginated list
 *   GET /api/flashcards/random   → random sample
 *   GET /api/flashcards/:id      → one card
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const {
  listFlashcards,
  getFlashcard,
  getRandomFlashcards,
} = require('../controllers/flashcardController');

const router = express.Router();

const listQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced', 'mixed'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

const randomQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced', 'mixed'),
  count: Joi.number().integer().min(1).max(100).default(20),
});

router.get('/', validate(listQuerySchema, 'query'), listFlashcards);
router.get('/random', validate(randomQuerySchema, 'query'), getRandomFlashcards);
router.get('/:id', getFlashcard);

module.exports = router;
