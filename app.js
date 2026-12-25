/**
 * app.js — Express application
 * ---------------------------------------------------------------------------
 * Builds the MedPrep AI Express app but does NOT start a listener.
 *
 * HTML routes (Phase 16-18):
 *   GET  /                        → public/index.html
 *   GET  /subjects                → public/pages/subjects.html
 *   GET  /subjects/:slug          → public/pages/subject.html
 *   GET  /quiz                    → public/pages/quiz-soon.html (placeholder)
 *
 * JSON routes:
 *   GET  /health
 *   GET  /api                     → metadata + endpoint index
 *   /api/subjects/*               (Phase 6)
 *   /api/topics/*                 (Phase 6)
 *   /api/questions/*              (Phase 7)
 *   /api/ai/*                     (Phases 9, 13)
 *   /api/exams/*                  (Phases 10-12)
 *   /api/revision-notes/*         (Phase 13)
 *   /api/flashcards/*             (Phase 13)
 *   /api/offline/*                (Phase 14)
 * ---------------------------------------------------------------------------
 */

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');

const env = require('./config/env');
const { getDatabaseState } = require('./config/db');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');

const subjectRoutes = require('./routes/subjectRoutes');
const topicRoutes = require('./routes/topicRoutes');
const questionRoutes = require('./routes/questionRoutes');
const aiRoutes = require('./routes/aiRoutes');
const examRoutes = require('./routes/examRoutes');
const revisionNoteRoutes = require('./routes/revisionNoteRoutes');
const flashcardRoutes = require('./routes/flashcardRoutes');
const offlineRoutes = require('./routes/offlineRoutes');

const pkg = require('./package.json');

const app = express();

app.disable('x-powered-by');

app.use(helmet());

app.use(
  cors({
    origin: env.cors.origin,
    credentials: false,
  })
);

if (!env.isTest) {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

const BODY_LIMIT = '2mb';
app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

const apiLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  max: env.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down and try again later.',
    },
  },
});
app.use('/api', apiLimiter);

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: env.appName,
    version: pkg.version,
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: getDatabaseState(),
  });
});

// ---------------------------------------------------------------------------
// HTML pages
// ---------------------------------------------------------------------------
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/subjects', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'subjects.html'));
});

app.get('/subjects/:slug', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'subject.html'));
});

app.get('/quiz', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'quiz.html'));
});

app.get('/play', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'play.html'));
});

app.get('/results', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'results.html'));
});

app.get('/results/:id', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'results.html'));
});

app.get('/history', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'history.html'));
});

app.get('/mistakes', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'mistakes.html'));
});

app.get('/labs', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'labs.html'));
});

app.get('/calculators', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'calculators.html'));
});

app.get('/achievements', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'achievements.html'));
});

app.get('/dashboard', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'dashboard.html'));
});

app.get('/assistant', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'assistant.html'));
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'admin.html'));
});

app.get('/flashcards', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'flashcards.html'));
});

app.get('/notes', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'notes.html'));
});

app.get('/notes/:idOrSlug', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pages', 'note.html'));
});

// ---------------------------------------------------------------------------
// Favicon
// ---------------------------------------------------------------------------
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// PWA: manifest + service worker with explicit content types
app.get('/manifest.json', (_req, res) => {
  res.type('application/manifest+json');
  res.sendFile(path.join(__dirname, 'public', 'manifest.json'));
});

app.get('/service-worker.js', (_req, res) => {
  res.type('application/javascript');
  res.set('Service-Worker-Allowed', '/');
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'service-worker.js'));
});

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------
app.use(
  express.static(path.join(__dirname, 'public'), {
    index: false,
    // Production: cache static assets for 7 days, refresh in background
    // via the service worker. Development: no cache.
    maxAge: env.isProduction ? '7d' : 0,
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      // Immutable-by-hash assets (icons, manifest) can be cached for longer
      if (filePath.endsWith('.svg') || filePath.endsWith('manifest.json')) {
        res.setHeader(
          'Cache-Control',
          env.isProduction ? 'public, max-age=604800, immutable' : 'no-cache'
        );
      }
    },
  })
);

// ---------------------------------------------------------------------------
// API index
// ---------------------------------------------------------------------------
app.get('/api', (_req, res) => {
  res.json({
    success: true,
    name: env.appName,
    version: pkg.version,
    environment: env.nodeEnv,
    data: {
      message: 'MedPrep AI API root. Feature endpoints are added in later phases.',
      available: [
        '/health',
        '/api',
        '/api/subjects',
        '/api/topics',
        '/api/questions',
        '/api/ai/questions/generate',
        '/api/ai/revision-notes/generate',
        '/api/ai/flashcards/generate',
        '/api/exams',
        '/api/revision-notes',
        '/api/flashcards',
        '/api/offline/bundle',
        '/api/offline/bundle/meta',
        '/api/offline/sync',
      ],
    },
  });
});

// ---------------------------------------------------------------------------
// Feature routes
// ---------------------------------------------------------------------------
app.use('/api/subjects', subjectRoutes);
app.use('/api/topics', topicRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/revision-notes', revisionNoteRoutes);
app.use('/api/flashcards', flashcardRoutes);
app.use('/api/offline', offlineRoutes);
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

app.use(notFoundHandler);

app.use(errorHandler);

module.exports = app;



