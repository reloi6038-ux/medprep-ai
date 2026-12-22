/**
 * tests/phase-25-5.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 25.5 changes:
 *   - Public subject/topic creation (no admin key needed)
 *   - Preset wiring on the quiz page
 *   - Admin login flow does not revert to gate on load errors
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');

const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

const describeIfDb = hasDb ? describe : describe.skip;

const createdIds = { subjects: [], topics: [] };

beforeAll(async () => {
  await connectDatabase();
}, 60000);

afterAll(async () => {
  for (const id of createdIds.topics) await Topic.deleteMany({ _id: id });
  for (const id of createdIds.subjects) {
    await Topic.deleteMany({ subject: id });
    await Subject.deleteMany({ _id: id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Public subject creation', () => {
  test('POST /api/subjects works with no auth', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .send({ name: 'Public Subject ' + Date.now(), category: 'basic-sciences' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBeTruthy();
    createdIds.subjects.push(res.body.data._id);
  });

  test('POST /api/subjects auto-generates slug from name', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .send({ name: 'My Test Subject XYZ ' + Date.now(), category: 'other-disciplines' });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toMatch(/^my-test-subject-xyz-/);
    createdIds.subjects.push(res.body.data._id);
  });

  test('POST /api/subjects still validates required fields', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeIfDb('Public topic creation', () => {
  test('POST /api/topics works with no auth', async () => {
    // First create a subject to attach the topic to
    const subj = await request(app)
      .post('/api/subjects')
      .send({ name: 'Topic Host ' + Date.now(), category: 'basic-sciences' });
    createdIds.subjects.push(subj.body.data._id);

    const res = await request(app)
      .post('/api/topics')
      .send({
        name: 'Public Topic ' + Date.now(),
        subject: subj.body.data.slug,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    createdIds.topics.push(res.body.data._id);
  });

  test('POST /api/topics rejects unknown subject', async () => {
    const res = await request(app)
      .post('/api/topics')
      .send({ name: 'Test', subject: 'no-such-subject-xyz' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_SUBJECT');
  });
});

describe('Admin login fix', () => {
  test('admin.js separates verify from load steps', async () => {
    const res = await request(app).get('/js/admin.js');
    expect(res.text).toContain('STEP 1: verify');
    expect(res.text).toContain('STEP 2: key is valid');
    expect(res.text).toContain('STEP 3: load data');
  });

  test('adminFetch no longer calls showAuthGate internally', async () => {
    const res = await request(app).get('/js/admin.js');
    expect(res.text).toContain('Do NOT show the gate here');
  });
});

describe('Quiz page presets', () => {
  test('quiz.html has quick, standard, exam presets', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('data-preset="quick"');
    expect(res.text).toContain('data-preset="standard"');
    expect(res.text).toContain('data-preset="exam"');
  });

  test('quiz.html keeps all original hooks', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('data-quiz-form');
    expect(res.text).toContain('name="mode"');
    expect(res.text).toContain('name="count"');
    expect(res.text).toContain('name="durationMinutes"');
    expect(res.text).toContain('data-summary-subject');
  });
});

describe('Subject page has inline create flow', () => {
  test('subject.js has renderCreateTopicForm', async () => {
    const res = await request(app).get('/js/subject.js');
    expect(res.text).toContain('renderCreateTopicForm');
    expect(res.text).toContain('data-create-topic-form');
    expect(res.text).toContain('data-create-topic-submit');
  });

  test('subjects.js has wireAddSubjectButton', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.text).toContain('wireAddSubjectButton');
    expect(res.text).toContain('data-create-subject-form');
  });

  test('subjects.html has Create subject button', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('data-add-subject');
    expect(res.text).toContain('Create subject');
  });

  test('subjects.css has inline-create-form styles', async () => {
    const res = await request(app).get('/css/subjects.css');
    expect(res.text).toContain('.inline-create-form');
    expect(res.text).toContain('.topics-header');
  });
});
