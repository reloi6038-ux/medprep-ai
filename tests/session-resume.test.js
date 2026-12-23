/**
 * tests/session-resume.test.js
 * ---------------------------------------------------------------------------
 * Phase 26.5 — session resume banner feature.
 *   - Backend: GET /api/exams/in-progress
 *   - Frontend: banner markup, styles, JS wiring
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

const hasDb = Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

const describeIfDb = hasDb ? describe : describe.skip;

const TEST_ANON = 'resume-banner-test-' + Date.now();
const OTHER_ANON = 'resume-other-user-' + Date.now();

let subject = null;

beforeAll(async () => {
  await connectDatabase();
  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  await ExamSession.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
}, 60000);

afterAll(async () => {
  await ExamSession.deleteMany({ anonymousId: { $in: [TEST_ANON, OTHER_ANON] } });
  await disconnectDatabase();
}, 30000);

describe('Resume banner — frontend markup', () => {
  test('index.html has the resume banner container', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('data-resume-banner');
    expect(res.text).toContain('class="resume-banner"');
  });

  test('resume banner is hidden by default', async () => {
    const res = await request(app).get('/');
    expect(res.text).toMatch(/resume-banner[^>]*\bhidden/);
  });

  test('home.js has loadResumeBanner', async () => {
    const res = await request(app).get('/js/home.js');
    expect(res.text).toContain('function loadResumeBanner');
    expect(res.text).toContain('renderResumeBanner');
    expect(res.text).toContain('formatRemaining');
    expect(res.text).toContain('/api/exams/in-progress');
  });

  test('home.js calls loadResumeBanner in boot', async () => {
    const res = await request(app).get('/js/home.js');
    expect(res.text).toMatch(/loadResumeBanner\(\)/);
  });

  test('landing.css has resume-banner styles', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).toContain('.resume-banner');
    expect(res.text).toContain('.resume-banner__icon');
    expect(res.text).toContain('.resume-banner__title');
    expect(res.text).toContain('.resume-banner__meta');
    expect(res.text).toContain('.resume-banner__actions');
    expect(res.text).toContain('.resume-banner__dismiss');
  });

  test('resume banner respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });
});

describeIfDb('Resume banner — backend endpoint', () => {
  test('returns empty array when no anonymousId header', async () => {
    const res = await request(app).get('/api/exams/in-progress');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(0);
  });

  test('returns empty array when user has no sessions', async () => {
    const res = await request(app)
      .get('/api/exams/in-progress')
      .set('X-Anonymous-Id', 'fresh-user-no-sessions-' + Date.now());
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('returns an in-progress practice session with correct shape', async () => {
    const questionId = new mongoose.Types.ObjectId();
    const questionId2 = new mongoose.Types.ObjectId();

    const session = await ExamSession.create({
      anonymousId: TEST_ANON,
      mode: 'practice',
      subject: subject._id,
      difficulty: 'mixed',
      questionType: 'mcq',
      questions: [
        { question: questionId, order: 0 },
        { question: questionId2, order: 1 },
      ],
      answers: [
        { question: questionId, selected: 'A', flagged: false },
        { question: questionId2, selected: null, flagged: false },
      ],
      startedAt: new Date(),
      status: 'in-progress',
    });

    const res = await request(app).get('/api/exams/in-progress').set('X-Anonymous-Id', TEST_ANON);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    const entry = res.body.data[0];
    expect(entry._id).toBe(String(session._id));
    expect(entry.mode).toBe('practice');
    expect(entry.subject.slug).toBe('cardiology');
    expect(entry.totalQuestions).toBe(2);
    expect(entry.answeredCount).toBe(1);
    expect(entry.state).toBe('resumable');
    expect(entry.remainingSeconds).toBeNull();
  });

  test('expired exam sessions return state: expired', async () => {
    const questionId = new mongoose.Types.ObjectId();
    const pastEndsAt = new Date(Date.now() - 5 * 60 * 1000);

    const session = await ExamSession.create({
      anonymousId: TEST_ANON,
      mode: 'exam',
      subject: subject._id,
      durationMinutes: 30,
      questions: [{ question: questionId, order: 0 }],
      answers: [{ question: questionId, selected: 'A', flagged: false }],
      startedAt: new Date(Date.now() - 40 * 60 * 1000),
      endsAt: pastEndsAt,
      status: 'in-progress',
    });

    const res = await request(app).get('/api/exams/in-progress').set('X-Anonymous-Id', TEST_ANON);

    expect(res.status).toBe(200);
    const expired = res.body.data.find((s) => s._id === String(session._id));
    expect(expired).toBeDefined();
    expect(expired.state).toBe('expired');
    expect(expired.remainingSeconds).toBe(0);
  });

  test('sessions for a different anonymousId are not returned', async () => {
    const questionId = new mongoose.Types.ObjectId();
    const session = await ExamSession.create({
      anonymousId: OTHER_ANON,
      mode: 'practice',
      subject: subject._id,
      questions: [{ question: questionId, order: 0 }],
      answers: [{ question: questionId, selected: null, flagged: false }],
      startedAt: new Date(),
      status: 'in-progress',
    });

    const res = await request(app).get('/api/exams/in-progress').set('X-Anonymous-Id', TEST_ANON);

    expect(res.status).toBe(200);
    expect(res.body.data.every((s) => s._id !== String(session._id))).toBe(true);
  });

  test('submitted sessions are excluded', async () => {
    const questionId = new mongoose.Types.ObjectId();
    const session = await ExamSession.create({
      anonymousId: TEST_ANON,
      mode: 'practice',
      subject: subject._id,
      questions: [{ question: questionId, order: 0 }],
      answers: [{ question: questionId, selected: 'A', flagged: false }],
      startedAt: new Date(),
      status: 'submitted',
      submittedAt: new Date(),
    });

    const res = await request(app).get('/api/exams/in-progress').set('X-Anonymous-Id', TEST_ANON);

    expect(res.body.data.every((s) => s._id !== String(session._id))).toBe(true);
  });

  test('sessions older than 30 days are excluded', async () => {
    const questionId = new mongoose.Types.ObjectId();
    const oldSession = await ExamSession.create({
      anonymousId: TEST_ANON,
      mode: 'practice',
      subject: subject._id,
      questions: [{ question: questionId, order: 0 }],
      answers: [{ question: questionId, selected: null, flagged: false }],
      startedAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
      status: 'in-progress',
    });

    const res = await request(app).get('/api/exams/in-progress').set('X-Anonymous-Id', TEST_ANON);

    expect(res.body.data.every((s) => s._id !== String(oldSession._id))).toBe(true);
  });

  test('respects the limit query parameter', async () => {
    const res = await request(app)
      .get('/api/exams/in-progress?limit=1')
      .set('X-Anonymous-Id', TEST_ANON);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(1);
  });
});
