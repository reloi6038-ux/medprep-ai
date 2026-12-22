/**
 * controllers/revisionNoteController.js
 * ---------------------------------------------------------------------------
 * HTTP layer for /api/revision-notes.
 * ---------------------------------------------------------------------------
 */

const asyncHandler = require('../utils/asyncHandler');
const revisionNoteService = require('../services/revisionNoteService');

const listNotes = asyncHandler(async (req, res) => {
  const { subject, topic, page, limit } = req.query;
  const result = await revisionNoteService.listNotes({ subject, topic, page, limit });
  res.json({ success: true, data: result.items, meta: result.meta });
});

const getNote = asyncHandler(async (req, res) => {
  const note = await revisionNoteService.getNote({ idOrSlug: req.params.idOrSlug });
  res.json({ success: true, data: note });
});

module.exports = { listNotes, getNote };
