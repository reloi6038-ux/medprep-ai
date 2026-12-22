/**
 * routes/questionRoutes.js
 * ---------------------------------------------------------------------------
 * /api/questions/*
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');
const {
  listQuestions,
  getRandomQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  questionStats,
} = require('../controllers/questionController');
const validate = require('../middleware/validate');
const adminAuth = require('../middleware/adminAuth');

const router = express.Router();

// ---------- Schemas ----------

const listQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(20),
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced'),
  questionType: Joi.string().valid('mcq', 'clinical-case', 'surgical-scenario'),
  source: Joi.string().valid('manual', 'ai', 'community'),
  verified: Joi.boolean(),
  tags: Joi.array().items(Joi.string()).max(20),
});

const randomQuerySchema = Joi.object({
  count: Joi.number().integer().min(1).max(50).default(10),
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced'),
  questionType: Joi.string().valid('mcq', 'clinical-case', 'surgical-scenario'),
});

const optionSchema = Joi.object({
  label: Joi.string().valid('A', 'B', 'C', 'D').required(),
  text: Joi.string().trim().min(1).max(500).required(),
});

const questionBodySchema = Joi.object({
  stem: Joi.string().trim().min(5).max(2000).required(),
  options: Joi.array().items(optionSchema).length(4).required(),
  correctOption: Joi.string().valid('A', 'B', 'C', 'D').required(),
  explanation: Joi.string().trim().min(5).max(4000).required(),
  explanationPerOption: Joi.array()
    .items(
      Joi.object({
        label: Joi.string().valid('A', 'B', 'C', 'D').required(),
        text: Joi.string().trim().max(1000).required(),
      })
    )
    .optional(),
  subject: Joi.string().trim().max(150).required(), // ObjectId or slug
  topic: Joi.string().trim().max(150).required(), // ObjectId or slug
  difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced').default('intermediate'),
  questionType: Joi.string().valid('mcq', 'clinical-case', 'surgical-scenario').default('mcq'),
  tags: Joi.array().items(Joi.string().trim().max(50)).max(20).default([]),
  source: Joi.string().valid('manual', 'ai', 'community').default('manual'),
  verified: Joi.boolean().default(false),
  language: Joi.string().default('en'),
});

// ---------- Routes ----------

router.get('/', validate(listQuerySchema, 'query'), listQuestions);
router.get('/random', validate(randomQuerySchema, 'query'), getRandomQuestions);
router.get('/stats', questionStats);
router.get('/:id', getQuestion);

router.post('/', adminAuth, validate(questionBodySchema, 'body'), createQuestion);
router.put('/:id', adminAuth, validate(questionBodySchema, 'body'), updateQuestion);
router.delete('/:id', adminAuth, deleteQuestion);

module.exports = router;
