/**
 * routes/adminRoutes.js — /api/admin/*
 *
 * Currently exposes a lightweight /verify endpoint so the admin UI can
 * confirm the entered key without attempting a write.
 */

const express = require('express');
const adminAuth = require('../middleware/adminAuth');

const router = express.Router();

router.use(adminAuth);

router.get('/verify', (_req, res) => {
  res.json({ success: true, data: { valid: true } });
});

module.exports = router;
