/**
 * controllers/flashcardController.js
 * ---------------------------------------------------------------------------
 * HTTP layer for /api/flashcards.
 * ---------------------------------------------------------------------------
 */

const asyncHandler = require('../utils/asyncHandler');
const flashcardService = require('../services/flashcardService');

const listFlashcards = asyncHandler(async (req, res) => {
  const { subject, topic, difficulty, page, limit } = req.query;
  const result = await flashcardService.listFlashcards({
    subject,
    topic,
    difficulty,
    page,
    limit,
  });
  res.json({ success: true, data: result.items, meta: result.meta });
});

const getFlashcard = asyncHandler(async (req, res) => {
  const card = await flashcardService.getFlashcard(req.params.id);
  res.json({ success: true, data: card });
});

const getRandomFlashcards = asyncHandler(async (req, res) => {
  const { subject, topic, difficulty, count } = req.query;
  const result = await flashcardService.getRandomFlashcards({
    subject,
    topic,
    difficulty,
    count,
  });
  res.json({ success: true, data: result.items, meta: result.meta });
});

module.exports = { listFlashcards, getFlashcard, getRandomFlashcards };
