/**
 * tests/dashboard.test.js
 * ---------------------------------------------------------------------------
 * Tests for the dashboard feature (Phase 26.6).
 *   - Frontend markup, CSS, JS wiring
 *   - Backend endpoint + aggregation
 *   - Streak calculation logic (unit tests)
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const ExamSession = require('../models/ExamSession');
const ClientProgress = require('../models/ClientProgress');
const { calculateStreak } = require('../services/dashboardService');

const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');
const describeIfDb = hasDb ? describe : describe.skip;

const TEST_ANON = 'dashboard-test-' + Date.now();
const OTHER_ANON = 'dashboard-other-' + Date.now();

let subject = null;

beforeAll(async () => {
  await connectDatabase();
  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  await ExamSession.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
  await ClientProgress.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
}, 60000);

afterAll(async () => {
  await ExamSession.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
  await ClientProgress.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
  await disconnectDatabase();
}, 30000);

// ---------- Unit tests: streak logic ----------

describe('Dashboard — streak calculation (unit)', () => {
  test('empty dates → 0 streak', () => {
    const result = calculateStreak(new Set());
    expect(result.current).toBe(0);
    expect(result.longest).toBe(0);
  });

  test('today only → current = 1', () => {
    const today = new Date().toISOString().slice(0, 10);
    const result = calculateStreak(new Set([today]));
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
  });

  test('today + yesterday → current = 2, longest = 2', () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const result = calculateStreak(
      new Set([today.toISOString().slice(0, 10), yesterday.toISOString().slice(0, 10)])
    );
    expect(result.current).toBe(2);
    expect(result.longest).toBe(2);
  });

  test('yesterday only → streak is still alive (current = 1)', () => {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const result = calculateStreak(new Set([yesterday.toISOString().slice(0, 10)]));
    expect(result.current).toBe(1);
  });

  test('3 days ago only → streak broken (current = 0)', () => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 3);
    const result = calculateStreak(new Set([d.toISOString().slice(0, 10)]));
    expect(result.current).toBe(0);
    expect(result.longest).toBe(1);
  });

  test('longest streak tracks the best historical run', () => {
    // A run of 5 days, a gap, then 2 recent days
    const dates = new Set();
    const base = new Date();
    base.setUTCHours(0, 0, 0, 0);
    // 5 days ending 20 days ago
    for (let i = 0; i < 5; i += 1) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() - (20 + i));
      dates.add(d.toISOString().slice(0, 10));
    }
    // 2 days ending today
    for (let i = 0; i < 2; i += 1) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() - i);
      dates.add(d.toISOString().slice(0, 10));
    }
    const result = calculateStreak(dates);
    expect(result.current).toBe(2);
    expect(result.longest).toBe(5);
  });
});

// ---------- Frontend structure ----------

describe('Dashboard — frontend markup', () => {
  test('GET /dashboard returns HTML 200', async () => {
    const res = await request(app).get('/dashboard');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('dashboard page has all key elements', async () => {
    const res = await request(app).get('/dashboard');
    expect(res.text).toContain('data-dashboard-page');
    expect(res.text).toContain('data-dashboard-loading');
    expect(res.text).toContain('data-dashboard-empty');
    expect(res.text).toContain('data-dashboard-content');
    expect(res.text).toContain('data-streak-card');
    expect(res.text).toContain('data-streak-current');
    expect(res.text).toContain('data-streak-longest');
    expect(res.text).toContain('data-total-quizzes');
    expect(res.text).toContain('data-week-chart');
    expect(res.text).toContain('data-missed-list');
    expect(res.text).toContain('data-recent-list');
  });

  test('dashboard page has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/dashboard');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('dashboard page loads required scripts', async () => {
    const res = await request(app).get('/dashboard');
    expect(res.text).toContain('/js/dashboard.js');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/offline.js');
  });
});

describe('Dashboard — assets', () => {
  test('GET /css/dashboard.css returns 200', async () => {
    const res = await request(app).get('/css/dashboard.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.streak-card');
    expect(res.text).toContain('.total-card');
    expect(res.text).toContain('.week-chart');
    expect(res.text).toContain('.missed-item');
    expect(res.text).toContain('.recent-item');
  });

  test('GET /js/dashboard.js returns 200', async () => {
    const res = await request(app).get('/js/dashboard.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderStreak');
    expect(res.text).toContain('renderWeekly');
    expect(res.text).toContain('/api/dashboard');
  });

  test('chrome.js injects a Dashboard nav link', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('href="/dashboard"');
    expect(res.text).toContain('Dashboard');
  });
});

// ---------- Backend endpoint ----------

describeIfDb('Dashboard — API endpoint', () => {
  test('returns empty dashboard for no anonymousId', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totals.quizzes).toBe(0);
    expect(res.body.data.streak.current).toBe(0);
    expect(res.body.data.weekly.length).toBe(7);
    expect(res.body.data.recent).toEqual([]);
    expect(res.body.data.topMissed).toEqual([]);
  });

  test('returns empty dashboard for a user with no sessions', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('X-Anonymous-Id', 'fresh-user-' + Date.now());
    expect(res.status).toBe(200);
    expect(res.body.data.totals.quizzes).toBe(0);
    expect(res.body.data.streak.current).toBe(0);
  });

  test('aggregates submitted sessions correctly', async () => {
    const qId = new mongoose.Types.ObjectId();
    const now = new Date();

    await ExamSession.create({
      anonymousId: TEST_ANON,
      mode: 'practice',
      subject: subject._id,
      questions: [{ question: qId, order: 0 }],
      answers: [{ question: qId, selected: 'A', flagged: false }],
      startedAt: new Date(now.getTime() - 5 * 60 * 1000),
      submittedAt: now,
      status: 'submitted',
      results: {
        total: 3,
        correct: 2,
        incorrect: 1,
        unanswered: 0,
        scorePercentage: 66.67,
        timeUsedSeconds: 300,
        byTopic: [],
        recommendedTopics: [],
        questionResults: [
          {
            questionId: qId,
            selected: 'B',
            correctOption: 'A',
            correct: false,
            stem: 'Test Q',
            options: [],
            subject: { name: 'Cardiology', slug: 'cardiology' },
            topic: { name: 'Heart Failure', slug: 'heart-failure' },
            explanation: 'Test',
          },
        ],
      },
    });

    const res = await request(app)
      .get('/api/dashboard')
      .set('X-Anonymous-Id', TEST_ANON);

    expect(res.status).toBe(200);
    expect(res.body.data.totals.quizzes).toBe(1);
    expect(res.body.data.totals.questions).toBe(1);
    expect(res.body.data.totals.avgScore).toBeCloseTo(66.67, 1);
    expect(res.body.data.streak.current).toBeGreaterThanOrEqual(1);
    expect(res.body.data.recent.length).toBe(1);
    expect(res.body.data.recent[0].mode).toBe('practice');
    expect(res.body.data.recent[0].isOffline).toBe(false);
    expect(res.body.data.topMissed.length).toBe(1);
    expect(res.body.data.topMissed[0].topicName).toBe('Heart Failure');
    expect(res.body.data.topMissed[0].timesWrong).toBe(1);
  });

  test('weekly array always has 7 entries', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('X-Anonymous-Id', TEST_ANON);
    expect(res.body.data.weekly.length).toBe(7);
    res.body.data.weekly.forEach((d) => {
      expect(typeof d.date).toBe('string');
      expect(typeof d.label).toBe('string');
      expect(typeof d.quizzes).toBe('number');
      expect(typeof d.questions).toBe('number');
    });
  });

  test('merges offline sessions from ClientProgress', async () => {
    await ClientProgress.create({
      anonymousId: OTHER_ANON,
      sessions: [
        {
          sessionId: 'offline-test-session-1',
          mode: 'practice',
          status: 'submitted',
          subjectName: 'Cardiology',
          subjectSlug: 'cardiology',
          startedAt: new Date(Date.now() - 10 * 60 * 1000),
          submittedAt: new Date(),
          totalQuestions: 5,
          correct: 4,
          incorrect: 1,
          unanswered: 0,
          scorePercentage: 80,
          isOffline: true,
        },
      ],
      mistakes: [
        {
          questionId: 'q-xyz',
          timesWrong: 3,
          lastWrongAt: new Date(),
          subjectName: 'Cardiology',
          subjectSlug: 'cardiology',
          topicName: 'Arrhythmias',
          topicSlug: 'arrhythmias',
        },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard')
      .set('X-Anonymous-Id', OTHER_ANON);

    expect(res.status).toBe(200);
    expect(res.body.data.totals.quizzes).toBe(1);
    expect(res.body.data.totals.avgScore).toBe(80);
    expect(res.body.data.recent[0].isOffline).toBe(true);
    expect(res.body.data.topMissed.length).toBe(1);
    expect(res.body.data.topMissed[0].topicName).toBe('Arrhythmias');
    expect(res.body.data.topMissed[0].timesWrong).toBe(3);
  });

  test('sessions for a different anonymousId are excluded', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('X-Anonymous-Id', TEST_ANON);
    // Only TEST_ANON's sessions should appear — OTHER_ANON's are 1 quiz
    expect(res.body.data.totals.quizzes).toBe(1);
  });
});
