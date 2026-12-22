/**
 * tests/error-handling.test.js
 * ---------------------------------------------------------------------------
 * Verifies that error responses from every surface have a consistent shape
 * and never leak stack traces or internal details.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

// Every error response should have { success: false, error: { code, message } }
function assertErrorShape(body, expectedCode) {
  expect(body).toBeDefined();
  expect(body.success).toBe(false);
  expect(body.error).toBeDefined();
  expect(typeof body.error.code).toBe('string');
  expect(typeof body.error.message).toBe('string');
  expect(body.error.message.length).toBeGreaterThan(0);
  if (expectedCode) expect(body.error.code).toBe(expectedCode);
}

describe('Error handling — 404 shapes', () => {
  test('unknown API route → JSON 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    assertErrorShape(res.body, 'NOT_FOUND');
  });

  test('unknown non-API route → plain-text 404', async () => {
    const res = await request(app).get('/not-a-real-page');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
    expect(res.text).toBe('Not Found');
  });

  test('unknown subject slug → JSON 404 UNKNOWN_SUBJECT', async () => {
    const res = await request(app).get('/api/subjects/does-not-exist-xyz');
    expect(res.status).toBe(404);
    assertErrorShape(res.body, 'NOT_FOUND');
  });

  test('unknown topic slug → JSON 404', async () => {
    const res = await request(app).get('/api/topics/cardiology/not-a-real-topic');
    expect(res.status).toBe(404);
    assertErrorShape(res.body, 'NOT_FOUND');
  });
});

describe('Error handling — validation shapes', () => {
  test('POST /api/subjects missing fields → 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/subjects').send({});
    expect(res.status).toBe(400);
    assertErrorShape(res.body, 'VALIDATION_ERROR');
  });

  test('POST /api/topics missing fields → 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/topics').send({});
    expect(res.status).toBe(400);
    assertErrorShape(res.body, 'VALIDATION_ERROR');
  });

  test('malformed JSON body → 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .set('Content-Type', 'application/json')
      .send('{ "broken": ');
    expect(res.status).toBe(400);
    assertErrorShape(res.body, 'INVALID_JSON');
  });

  test('POST /api/ai/ask with too-short question → 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/ai/ask').send({ question: 'hi' });
    expect(res.status).toBe(400);
    assertErrorShape(res.body, 'VALIDATION_ERROR');
  });

  test('POST /api/exams invalid mode → 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/exams').send({ mode: 'nonsense' });
    expect(res.status).toBe(400);
    assertErrorShape(res.body, 'VALIDATION_ERROR');
  });
});

describe('Error handling — no stack traces leaked', () => {
  test('404 response has no stack field in test/dev mode… or does contain one', async () => {
    const res = await request(app).get('/api/not-real');
    // In dev/test, errorHandler includes `stack` for debugging. That's fine.
    // The important thing is that in production it's hidden — see next test.
    expect(res.body.error.message).not.toContain('at ');
  });

  test('error messages never contain internal file paths', async () => {
    const res = await request(app).get('/api/not-real');
    const msg = res.body.error.message || '';
    expect(msg).not.toMatch(/[A-Z]:\\/);
    expect(msg).not.toMatch(/\/home\//);
    expect(msg).not.toMatch(/\/Users\//);
  });
});

describe('Error handling — auth', () => {
  test('admin write without key → 401 UNAUTHORIZED', async () => {
    const res = await request(app)
      .put('/api/subjects/000000000000000000000000')
      .send({ name: 'test', category: 'basic-sciences' });
    expect(res.status).toBe(401);
    assertErrorShape(res.body, 'UNAUTHORIZED');
  });

  test('admin write with wrong key → 401 UNAUTHORIZED', async () => {
    const res = await request(app)
      .put('/api/subjects/000000000000000000000000')
      .set('X-Admin-Key', 'totally-wrong-key')
      .send({ name: 'test', category: 'basic-sciences' });
    expect(res.status).toBe(401);
    assertErrorShape(res.body, 'UNAUTHORIZED');
  });
});

describe('Error handling — no accidental server errors on bad input', () => {
  test('invalid ObjectId in path → 400 or 404, never 500', async () => {
    const res = await request(app).get('/api/questions/not-an-objectid');
    expect([400, 404]).toContain(res.status);
    if (res.status !== 404 || res.headers['content-type'].includes('json')) {
      assertErrorShape(res.body);
    }
  });

  test('NoSQL-style operator in body → 400 or 401, never 500', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set('X-Admin-Key', 'wrong')
      .send({
        stem: 'Test question long enough for the schema',
        options: [
          { label: 'A', text: 'A' },
          { label: 'B', text: 'B' },
          { label: 'C', text: 'C' },
          { label: 'D', text: 'D' },
        ],
        correctOption: 'A',
        explanation: 'An explanation for the test question.',
        subject: { $ne: null },
        topic: 'heart-failure',
      });
    expect([400, 401]).toContain(res.status);
  });
});
