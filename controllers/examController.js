/**
 * controllers/examController.js
 * ---------------------------------------------------------------------------
 * HTTP layer for exam sessions. All logic lives in examService.
 *
 * Every handler here reads X-Anonymous-Id (when present) and passes it to
 * the service so history and mistake-review results are scoped to that
 * browser without requiring user accounts.
 * ---------------------------------------------------------------------------
 */

const asyncHandler = require('../utils/asyncHandler');
const examService = require('../services/examService');

const createSession = asyncHandler(async (req, res) => {
  const anonymousId = req.get('X-Anonymous-Id') || null;
  const result = await examService.createSession({ ...req.body, anonymousId });
  res.status(201).json({ success: true, data: result });
});

const getSession = asyncHandler(async (req, res) => {
  const result = await examService.getSessionState({ sessionId: req.params.id });
  res.json({ success: true, data: result });
});

const saveAnswer = asyncHandler(async (req, res) => {
  const result = await examService.saveAnswer({
    sessionId: req.params.id,
    questionId: req.body.questionId,
    selected: req.body.selected,
    flagged: req.body.flagged,
  });
  res.json({ success: true, data: result });
});

const submitSession = asyncHandler(async (req, res) => {
  const result = await examService.submitSession({ sessionId: req.params.id });
  res.json({ success: true, data: result });
});

const getResults = asyncHandler(async (req, res) => {
  const data = await examService.getResults({ sessionId: req.params.id });
  res.json({ success: true, data });
});

const listHistory = asyncHandler(async (req, res) => {
  const anonymousId = req.get('X-Anonymous-Id') || null;
  const { page, limit } = req.query;
  const result = await examService.listHistory({ anonymousId, page, limit });
  res.json({ success: true, data: result.items, meta: result.meta });
});

const listInProgress = asyncHandler(async (req, res) => {
  const anonymousId = req.get('X-Anonymous-Id') || null;
  const limit = Math.min(5, Math.max(1, parseInt(req.query.limit, 10) || 3));
  const data = await examService.listInProgress({ anonymousId, limit });
  res.json({ success: true, data });
});
const getMistakes = asyncHandler(async (req, res) => {
  const anonymousId = req.get('X-Anonymous-Id') || null;
  const { subject, topic, limit } = req.query;
  const result = await examService.getMistakes({ anonymousId, subject, topic, limit });
  res.json({ success: true, data: result.items, meta: result.meta });
});

module.exports = {
  createSession,
  getSession,
  saveAnswer,
  submitSession,
  getResults,
  listHistory,
  getMistakes,
  listInProgress,
};
