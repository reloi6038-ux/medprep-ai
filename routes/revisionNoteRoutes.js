/**
 * routes/revisionNoteRoutes.js
 * ---------------------------------------------------------------------------
 * Mounted at /api/revision-notes in app.js.
 *
 *   GET /api/revision-notes              → paginated list
 *   GET /api/revision-notes/:idOrSlug    → one note (accepts ObjectId or slug)
 * ---------------------------------------------------------------------------
 */

const express = require('express');
const Joi = require('joi');

const validate = require('../middleware/validate');
const { listNotes, getNote } = require('../controllers/revisionNoteController');

const router = express.Router();

const listQuerySchema = Joi.object({
  subject: Joi.string().trim().max(150),
  topic: Joi.string().trim().max(150),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

router.get('/', validate(listQuerySchema, 'query'), listNotes);
router.get('/:idOrSlug', getNote);

module.exports = router;
