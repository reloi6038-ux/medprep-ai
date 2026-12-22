/**
 * tests/results.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 12 endpoints. All test questions live in a dedicated
 * topic `results-test-topic` created fresh in beforeAll and deleted in
 * afterAll, so seeded content cannot pollute the mistake counts.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const ExamSession = require('../models/ExamSession');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

const TEST_TOPIC_SLUG = 'results-test-topic';

const USER_1 = 'results-test-user-1';
const USER_2 = 'results-test-user-2';
const USER_ISO = 'results-test-user-isolated';
const TEST_USERS = [USER_1, USER_2, USER_ISO];

let subject = null;
let testTopic = null;
const testQuestionIds = [];

function makeQuestion(i) {
  return {
    stem: `RESULTS TEST Q${i}: Which is correct for question ${i}?`,
    options: [
      { label: 'A', text: `Option A for ${i}` },
      { label: 'B', text: `Option B for ${i}` },
      { label: 'C', text: `Option C for ${i}` },
      { label: 'D', text: `Option D for ${i}` },
    ],
    correctOption: 'A',
    explanation: `Explanation for question ${i}. Correct is A.`,
    difficulty: 'intermediate',
    questionType: 'mcq',
    source: 'manual',
    verified: true,
  };
}

async function ensureTestTopic(subjectId) {
  let t = await Topic.findOne({ subject: subjectId, slug: TEST_TOPIC_SLUG });
  if (!t) {
    t = await Topic.create({
      name: 'Results Test Topic',
      slug: TEST_TOPIC_SLUG,
      subject: subjectId,
      order: 999,
      isActive: true,
    });
  }
  await Question.deleteMany({ topic: t._id });
  return t;
}

async function createCompletedSession(anonymousId, answerPattern) {
  const create = await request(app).post('/api/exams').set('X-Anonymous-Id', anonymousId).send({
    mode: 'practice',
    subject: 'cardiology',
    topic: TEST_TOPIC_SLUG,
    count: 3,
  });

  if (create.status !== 201) {
    throw new Error(`Failed to create session: ${create.status} ${JSON.stringify(create.body)}`);
  }

  const sessionId = create.body.data.session._id;
  const questions = create.body.data.questions;

  for (let i = 0; i < questions.length; i += 1) {
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[i]._id, selected: answerPattern[i] });
  }

  const submit = await request(app).post(`/api/exams/${sessionId}/submit`);
  return { sessionId, questions, submit };
}

beforeAll(async () => {
  await connectDatabase();

  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  if (!subject) {
    throw new Error('No seeded Cardiology subject. Run `npm run seed` before `npm test`.');
  }

  testTopic = await ensureTestTopic(subject._id);

  await ExamSession.deleteMany({ anonymousId: { $in: TEST_USERS } });

  for (let i = 0; i < 3; i += 1) {
    const doc = await Question.create({
      ...makeQuestion(i),
      subject: subject._id,
      topic: testTopic._id,
    });
    testQuestionIds.push(doc._id);
  }

  // USER_1: 3 sessions → 1 + 2 + 0 = 3 mistakes
  await createCompletedSession(USER_1, ['A', 'A', 'B']);
  await createCompletedSession(USER_1, ['A', 'B', 'B']);
  await createCompletedSession(USER_1, ['A', 'A', 'A']);

  // USER_2: 1 session → 3 mistakes
  await createCompletedSession(USER_2, ['B', 'B', 'B']);
}, 90000);

afterAll(async () => {
  await ExamSession.deleteMany({ anonymousId: { $in: TEST_USERS } });
  if (testQuestionIds.length) {
    await Question.deleteMany({ _id: { $in: testQuestionIds } });
  }
  if (testTopic) {
    await Topic.deleteOne({ _id: testTopic._id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Phase 12 — results, history, mistakes', () => {
  describe('GET /api/exams/:id/results', () => {
    test('returns full results for a submitted session', async () => {
      const create = await request(app).post('/api/exams').set('X-Anonymous-Id', USER_ISO).send({
        mode: 'practice',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 3,
      });
      const sessionId = create.body.data.session._id;
      const questions = create.body.data.questions;

      await request(app)
        .put(`/api/exams/${sessionId}/answer`)
        .send({ questionId: questions[0]._id, selected: 'A' });
      await request(app)
        .put(`/api/exams/${sessionId}/answer`)
        .send({ questionId: questions[1]._id, selected: 'A' });
      await request(app)
        .put(`/api/exams/${sessionId}/answer`)
        .send({ questionId: questions[2]._id, selected: 'B' });
      await request(app).post(`/api/exams/${sessionId}/submit`);

      const res = await request(app).get(`/api/exams/${sessionId}/results`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.session.status).toBe('submitted');
      expect(res.body.data.session.mode).toBe('practice');
      expect(res.body.data.summary.total).toBe(3);
      expect(res.body.data.summary.correct).toBe(2);
      expect(res.body.data.summary.incorrect).toBe(1);
      expect(res.body.data.summary.unanswered).toBe(0);
      expect(res.body.data.summary.scorePercentage).toBeCloseTo(66.67, 1);
      expect(res.body.data.questions.length).toBe(3);
      expect(res.body.data.questions[0].explanation).toBeTruthy();
      expect(res.body.data.questions[0].subject).toBeTruthy();
      expect(res.body.data.questions[0].topic).toBeTruthy();
    });

    test('returns 409 RESULTS_NOT_READY for an in-progress session', async () => {
      const create = await request(app).post('/api/exams').set('X-Anonymous-Id', USER_ISO).send({
        mode: 'practice',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 2,
      });
      const sessionId = create.body.data.session._id;

      const res = await request(app).get(`/api/exams/${sessionId}/results`);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('RESULTS_NOT_READY');
    });

    test('returns 404 for unknown session', async () => {
      const res = await request(app).get('/api/exams/aaaaaaaaaaaaaaaaaaaaaaaa/results');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/exams/history', () => {
    test('returns history for USER_1 (3+ sessions)', async () => {
      const res = await request(app)
        .get('/api/exams/history?limit=10')
        .set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
    });

    test('returns history for USER_2 (1 session)', async () => {
      const res = await request(app)
        .get('/api/exams/history?limit=10')
        .set('X-Anonymous-Id', USER_2);

      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(1);
      expect(res.body.data.length).toBe(1);
    });

    test('returns empty history for a fresh anonymousId', async () => {
      const res = await request(app)
        .get('/api/exams/history')
        .set('X-Anonymous-Id', 'brand-new-user-never-existed');

      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(0);
      expect(res.body.data).toEqual([]);
    });

    test('paginates correctly', async () => {
      const res = await request(app)
        .get('/api/exams/history?page=1&limit=2')
        .set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      expect(res.body.meta.page).toBe(1);
      expect(res.body.meta.limit).toBe(2);
      expect(res.body.meta.pages).toBeGreaterThanOrEqual(1);
    });
  });

  describe('GET /api/exams/mistakes', () => {
    test('returns 3 mistakes for USER_1 (sum of timesWrong)', async () => {
      const res = await request(app)
        .get('/api/exams/mistakes?limit=50')
        .set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.meta.totalMistakes).toBe(3);
      expect(res.body.meta.uniqueQuestions).toBeGreaterThanOrEqual(1);
      expect(res.body.meta.uniqueQuestions).toBeLessThanOrEqual(3);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const first = res.body.data[0];
      expect(first.questionId).toBeTruthy();
      expect(first.stem).toBeTruthy();
      expect(first.correctOption).toBe('A');
      expect(first.explanation).toBeTruthy();
      expect(first.timesWrong).toBeGreaterThanOrEqual(1);
      expect(first.subject).toBeTruthy();
      expect(first.topic).toBeTruthy();
    });

    test('returns 3 mistakes for USER_2', async () => {
      const res = await request(app).get('/api/exams/mistakes').set('X-Anonymous-Id', USER_2);

      expect(res.status).toBe(200);
      expect(res.body.meta.totalMistakes).toBe(3);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    });

    test('filters by subject slug', async () => {
      const res = await request(app)
        .get('/api/exams/mistakes?subject=cardiology')
        .set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(res.body.meta.filters.subject).toBe('cardiology');
      expect(res.body.data.every((m) => m.subject && m.subject.slug === 'cardiology')).toBe(true);
    });

    test('filters by subject + topic slug', async () => {
      const res = await request(app)
        .get(`/api/exams/mistakes?subject=cardiology&topic=${TEST_TOPIC_SLUG}`)
        .set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.every((m) => m.topic && m.topic.slug === TEST_TOPIC_SLUG)).toBe(true);
    });

    test('returns empty for a fresh anonymousId', async () => {
      const res = await request(app)
        .get('/api/exams/mistakes')
        .set('X-Anonymous-Id', 'brand-new-user-never-existed');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.totalMistakes).toBe(0);
    });
  });

  describe('Route ordering', () => {
    test('/history is not treated as a session ID', async () => {
      const res = await request(app).get('/api/exams/history').set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.error).toBeUndefined();
    });

    test('/mistakes is not treated as a session ID', async () => {
      const res = await request(app).get('/api/exams/mistakes').set('X-Anonymous-Id', USER_1);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.error).toBeUndefined();
    });
  });
});
