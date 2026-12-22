/**
 * tests/admin-api.test.js
 * ---------------------------------------------------------------------------
 * Tests for the admin write endpoints for subjects and topics.
 * Skips if ADMIN_KEY is not set (unlikely but safe).
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');

const hasAdminKey = Boolean(env.adminKey) && env.adminKey !== 'your_admin_key_here';
const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

const describeIfReady = hasAdminKey && hasDb ? describe : describe.skip;

const ADMIN = () => ({ 'X-Admin-Key': env.adminKey });

const TEST_SUBJECT_NAME = 'ADMIN TEST Subject ' + Date.now();
const TEST_SUBJECT_SLUG = 'admin-test-subject-' + Date.now();
const TEST_TOPIC_NAME = 'Admin Test Topic ' + Date.now();
const TEST_TOPIC_SLUG = 'admin-test-topic-' + Date.now();

let createdSubjectId = null;
let createdTopicId = null;

beforeAll(async () => {
  await connectDatabase();
}, 60000);

afterAll(async () => {
  if (createdTopicId) await Topic.deleteMany({ _id: createdTopicId });
  if (createdSubjectId) {
    await Topic.deleteMany({ subject: createdSubjectId });
    await Subject.deleteMany({ _id: createdSubjectId });
  }
  await disconnectDatabase();
}, 30000);

describeIfReady('Admin API — auth', () => {
  test('POST /api/subjects without admin key succeeds (public create)', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .send({ name: 'Public Test ' + Date.now(), category: 'basic-sciences' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    // Cleanup so we don't pollute the DB
    if (res.body.data && res.body.data._id) {
      await Subject.deleteOne({ _id: res.body.data._id });
    }
  });

  test('POST /api/subjects with any admin key header still succeeds (header ignored for public create)', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .set('X-Admin-Key', 'wrong-key-xyz')
      .send({ name: 'Public Test 2 ' + Date.now(), category: 'basic-sciences' });
    expect(res.status).toBe(201);
    if (res.body.data && res.body.data._id) {
      await Subject.deleteOne({ _id: res.body.data._id });
    }
  });

  test('GET /api/admin/verify with valid key → 200', async () => {
    const res = await request(app).get('/api/admin/verify').set(ADMIN());
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('GET /api/admin/verify without key → 401', async () => {
    const res = await request(app).get('/api/admin/verify');
    expect(res.status).toBe(401);
  });
});

describeIfReady('Admin API — subjects', () => {
  test('POST /api/subjects creates a subject with explicit slug', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .set(ADMIN())
      .send({
        name: TEST_SUBJECT_NAME,
        slug: TEST_SUBJECT_SLUG,
        category: 'basic-sciences',
        description: 'Created by automated tests',
        order: 1,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe(TEST_SUBJECT_SLUG);
    expect(res.body.data.category).toBe('basic-sciences');
    createdSubjectId = res.body.data._id;
  });

  test('POST /api/subjects auto-generates slug if none provided', async () => {
    const uniqueName = 'Auto Slug Test ' + Date.now();
    const res = await request(app)
      .post('/api/subjects')
      .set(ADMIN())
      .send({ name: uniqueName, category: 'other-disciplines' });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toMatch(/^auto-slug-test-/);

    // Cleanup
    await Subject.deleteOne({ _id: res.body.data._id });
  });

  test('POST /api/subjects rejects duplicate slug', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .set(ADMIN())
      .send({
        name: 'Different Name ' + Date.now(),
        slug: TEST_SUBJECT_SLUG,
        category: 'basic-sciences',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SUBJECT_EXISTS');
  });

  test('POST /api/subjects rejects invalid category', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .set(ADMIN())
      .send({ name: 'Bad Cat ' + Date.now(), category: 'not-a-category' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('PUT /api/subjects/:id updates the subject', async () => {
    if (!createdSubjectId) return;
    const res = await request(app)
      .put('/api/subjects/' + createdSubjectId)
      .set(ADMIN())
      .send({ description: 'Updated description', order: 99 });

    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe('Updated description');
    expect(res.body.data.order).toBe(99);
  });

  test('GET /api/subjects?includeInactive=1 includes soft-deleted subjects', async () => {
    // Soft-delete the test subject
    if (!createdSubjectId) return;
    await request(app).delete('/api/subjects/' + createdSubjectId).set(ADMIN());

    // Regular list should NOT show it
    const without = await request(app).get('/api/subjects');
    const foundWithout = without.body.data.find((s) => s._id === createdSubjectId);
    expect(foundWithout).toBeUndefined();

    // With includeInactive should show it
    const withInactive = await request(app).get('/api/subjects?includeInactive=1');
    const foundWith = withInactive.body.data.find((s) => s._id === createdSubjectId);
    expect(foundWith).toBeDefined();
    expect(foundWith.isActive).toBe(false);
  });

  test('PUT /api/subjects/:id restores a soft-deleted subject', async () => {
    if (!createdSubjectId) return;
    const res = await request(app)
      .put('/api/subjects/' + createdSubjectId)
      .set(ADMIN())
      .send({ isActive: true });

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(true);
  });
});

describeIfReady('Admin API — topics', () => {
  test('POST /api/topics creates a topic in the test subject', async () => {
    if (!createdSubjectId) return;
    const res = await request(app)
      .post('/api/topics')
      .set(ADMIN())
      .send({
        name: TEST_TOPIC_NAME,
        slug: TEST_TOPIC_SLUG,
        subject: TEST_SUBJECT_SLUG,
        description: 'Created by automated tests',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe(TEST_TOPIC_SLUG);
    expect(res.body.data.subject.slug).toBe(TEST_SUBJECT_SLUG);
    createdTopicId = res.body.data._id;
  });

  test('POST /api/topics rejects duplicate slug in same subject', async () => {
    if (!createdSubjectId) return;
    const res = await request(app)
      .post('/api/topics')
      .set(ADMIN())
      .send({
        name: 'Different Name',
        slug: TEST_TOPIC_SLUG,
        subject: TEST_SUBJECT_SLUG,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('TOPIC_EXISTS');
  });

  test('POST /api/topics rejects unknown subject', async () => {
    const res = await request(app)
      .post('/api/topics')
      .set(ADMIN())
      .send({
        name: 'Orphan Topic',
        slug: 'orphan-topic-' + Date.now(),
        subject: 'does-not-exist-xyz',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_SUBJECT');
  });

  test('PUT /api/topics/:id updates the topic', async () => {
    if (!createdTopicId) return;
    const res = await request(app)
      .put('/api/topics/' + createdTopicId)
      .set(ADMIN())
      .send({ description: 'Updated topic description', order: 5 });

    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe('Updated topic description');
    expect(res.body.data.order).toBe(5);
  });

  test('DELETE /api/topics/:id soft-deletes the topic', async () => {
    if (!createdTopicId) return;
    const res = await request(app)
      .delete('/api/topics/' + createdTopicId)
      .set(ADMIN());

    expect(res.status).toBe(200);
    expect(res.body.data.isActive).toBe(false);
  });
});


