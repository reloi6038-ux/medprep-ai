/**
 * tests/subjects.test.js
 * ---------------------------------------------------------------------------
 * Tests for /api/subjects and /api/topics.
 * Suite skips when MONGODB_URI is a placeholder.
 * ---------------------------------------------------------------------------
 */

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

beforeAll(async () => {
  await connectDatabase();
  const count = await Subject.countDocuments();
  if (count === 0) {
    throw new Error('No subjects in DB. Run `npm run seed` before `npm test`.');
  }
}, 60000);

afterAll(async () => {
  await disconnectDatabase();
}, 30000);

describeIfDb('Subject and topic APIs', () => {
  test('GET /api/subjects returns list with topic counts', async () => {
    const res = await request(app).get('/api/subjects');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);

    const cardio = res.body.data.find((s) => s.slug === 'cardiology');
    expect(cardio).toBeDefined();
    expect(cardio.topicCount).toBeGreaterThanOrEqual(8);
  });

  test('GET /api/subjects?category=clinical-medicine filters by category', async () => {
    const res = await request(app).get('/api/subjects?category=clinical-medicine');
    expect(res.status).toBe(200);
    expect(res.body.data.every((s) => s.category === 'clinical-medicine')).toBe(true);
  });

  test('GET /api/subjects/cardiology returns subject with topics', async () => {
    const res = await request(app).get('/api/subjects/cardiology');
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('cardiology');
    expect(Array.isArray(res.body.data.topics)).toBe(true);
    expect(res.body.data.topics.length).toBeGreaterThan(0);
  });

  test('GET /api/subjects/does-not-exist returns 404 JSON', async () => {
    const res = await request(app).get('/api/subjects/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('GET /api/subjects/cardiology/topics returns topic list', async () => {
    const res = await request(app).get('/api/subjects/cardiology/topics');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((t) => t.slug === 'heart-failure')).toBe(true);
  });

  test('GET /api/topics returns paginated list', async () => {
    const res = await request(app).get('/api/topics?limit=10');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeLessThanOrEqual(10);
    expect(res.body.meta).toBeDefined();
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.total).toBeGreaterThan(10);
  });

  test('GET /api/topics/cardiology/heart-failure returns one topic', async () => {
    const res = await request(app).get('/api/topics/cardiology/heart-failure');
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('heart-failure');
    expect(res.body.data.subject.slug).toBe('cardiology');
  });

  test('GET /api/topics/cardiology/not-a-topic returns 404', async () => {
    const res = await request(app).get('/api/topics/cardiology/not-a-topic');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
