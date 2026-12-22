/**
 * tests/questions.test.js
 * ---------------------------------------------------------------------------
 * End-to-end tests for the question management API.
 * Requires seeded subjects/topics. Suite skips when MONGODB_URI is a
 * placeholder.
 * ---------------------------------------------------------------------------
 */

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

let cardiology = null;
let heartFailure = null;
const createdIds = [];

const ADMIN_HEADERS = () => ({ 'X-Admin-Key': env.adminKey || 'test-key' });

beforeAll(async () => {
  await connectDatabase();
  cardiology = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  heartFailure = await Topic.findOne({ slug: 'heart-failure', isActive: true }).lean();
  if (!cardiology || !heartFailure) {
    throw new Error('DB not seeded. Run `npm run seed` before `npm test`.');
  }
}, 60000);

afterAll(async () => {
  if (createdIds.length) {
    await Question.deleteMany({ _id: { $in: createdIds } });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Question management API (Phase 7)', () => {
  test('rejects write without X-Admin-Key', async () => {
    const res = await request(app)
      .post('/api/questions')
      .send({ stem: 'Test', options: [], correctOption: 'A', explanation: 'test' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('creates a question with valid payload (admin)', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set(ADMIN_HEADERS())
      .send({
        stem: 'What is the most common cause of heart failure in the elderly?',
        options: [
          { label: 'A', text: 'Ischaemic heart disease' },
          { label: 'B', text: 'Valvular disease' },
          { label: 'C', text: 'Hypertension' },
          { label: 'D', text: 'Cardiomyopathy' },
        ],
        correctOption: 'A',
        explanation:
          'Ischaemic heart disease is the leading cause of heart failure in elderly patients.',
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data._id).toBeDefined();
    createdIds.push(res.body.data._id);
  });

  test('rejects creation with only 2 options (validation)', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set(ADMIN_HEADERS())
      .send({
        stem: 'Bad question',
        options: [
          { label: 'A', text: 'Only A' },
          { label: 'B', text: 'Only B' },
        ],
        correctOption: 'A',
        explanation: 'Bad explanation.',
        subject: 'cardiology',
        topic: 'heart-failure',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects creation with unknown subject slug', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set(ADMIN_HEADERS())
      .send({
        stem: 'Test question about unknown subject',
        options: [
          { label: 'A', text: 'A' },
          { label: 'B', text: 'B' },
          { label: 'C', text: 'C' },
          { label: 'D', text: 'D' },
        ],
        correctOption: 'A',
        explanation: 'Test explanation.',
        subject: 'nonexistent-subject',
        topic: 'heart-failure',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_SUBJECT');
  });

  test('lists questions filtered by subject', async () => {
    const res = await request(app).get('/api/questions?subject=cardiology&limit=5');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toBeDefined();
  });

  test('GET /api/questions/random excludes correctOption and explanation', async () => {
    const res = await request(app).get('/api/questions/random?count=1&subject=cardiology');
    expect(res.status).toBe(200);
    if (res.body.data.length > 0) {
      expect(res.body.data[0].correctOption).toBeUndefined();
      expect(res.body.data[0].explanation).toBeUndefined();
      expect(res.body.data[0].stem).toBeDefined();
      expect(res.body.data[0].options.length).toBe(4);
    }
  });

  test('updates a question (admin)', async () => {
    const targetId = createdIds[0];
    if (!targetId) return;
    const res = await request(app)
      .put(`/api/questions/${targetId}`)
      .set(ADMIN_HEADERS())
      .send({
        stem: 'Updated stem: most common cause of HF in elderly?',
        options: [
          { label: 'A', text: 'Ischaemic heart disease' },
          { label: 'B', text: 'Valvular disease' },
          { label: 'C', text: 'Hypertension' },
          { label: 'D', text: 'Cardiomyopathy' },
        ],
        correctOption: 'A',
        explanation: 'Updated explanation.',
        subject: 'cardiology',
        topic: 'heart-failure',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.stem).toMatch(/^Updated stem/);
  });

  test('soft-deletes a question (isActive=false)', async () => {
    const targetId = createdIds[0];
    if (!targetId) return;
    const res = await request(app).delete(`/api/questions/${targetId}`).set(ADMIN_HEADERS());
    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });

  test('GET /api/questions/:id returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/questions/60d5ec49f1b2c72b8c8e4f00');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('GET /api/questions/stats returns counts', async () => {
    const res = await request(app).get('/api/questions/stats');
    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(typeof res.body.data.total).toBe('number');
    expect(res.body.data.byDifficulty).toBeDefined();
    expect(Array.isArray(res.body.data.bySubject)).toBe(true);
  });
});
