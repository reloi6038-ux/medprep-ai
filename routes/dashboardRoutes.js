/**
 * routes/dashboardRoutes.js — /api/dashboard
 */

const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const dashboardService = require('../services/dashboardService');

const router = express.Router();

const dashboardHandler = asyncHandler(async (req, res) => {
  const anonymousId = req.get('X-Anonymous-Id') || null;
  const data = await dashboardService.getDashboard({ anonymousId });
  res.json({ success: true, data });
});

router.get('/', dashboardHandler);

module.exports = router;
