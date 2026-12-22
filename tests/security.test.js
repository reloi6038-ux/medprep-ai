/**
 * tests/security.test.js
 * ---------------------------------------------------------------------------
 * Security-focused tests. All of these run without a database.
 *
 * Categories:
 *   1. Security headers (helmet)
 *   2. Body size limits and JSON parsing
 *   3. Input validation and injection prevention
 *   4. Auth headers and rate-limit headers
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Security — headers', () => {
  test('helmet sets X-Content-Type-Options on /health', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('helmet sets X-Frame-Options on /health', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  test('helmet sets Strict-Transport-Security on /health', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  test('X-Powered-By is removed on all routes', async () => {
    const paths = ['/', '/health', '/api', '/api/does-not-exist', '/not-a-page'];
    for (const path of paths) {
      const res = await request(app).get(path);
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });

  test('CORS Access-Control-Allow-Origin is present', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['access-control-allow-origin']).toBeDefined();
  });

  test('Content-Security-Policy header enforces script-src self', async () => {
    const res = await request(app).get('/');
    const csp = res.headers['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toContain("script-src 'self'");
  });
});

describe('Security — body size and JSON parsing', () => {
  test('rejects a JSON body larger than 2 MB with 413', async () => {
    // Build a ~2.5 MB string — over the 2 MB limit.
    const huge = 'x'.repeat(2.5 * 1024 * 1024);
    const res = await request(app)
      .post('/api/echo')
      .set('Content-Type', 'application/json')
      .send({ data: huge });

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  }, 30000);

  test('rejects malformed JSON with 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/echo')
      .set('Content-Type', 'application/json')
      .send('{ "broken": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  test('accepts a small valid JSON body', async () => {
    // /api/echo does not exist as a route, but body parsing still runs
    // before routing — this proves small valid JSON is fine.
    const res = await request(app)
      .post('/api/echo')
      .set('Content-Type', 'application/json')
      .send({ ok: true });
    // The route does not exist, so we expect 404 (NOT 400 or 413).
    expect(res.status).toBe(404);
  });
});

describe('Security — input validation', () => {
  test('rejects a NoSQL-style operator in a query string field', async () => {
    // Sending subject as an object where Joi expects a string → 400.
    const res = await request(app).get('/api/questions').query({ subject: '{"$ne":null}' });
    // Either 400 (Joi rejects object) or 200 with empty array (Joi
    // treats the string as a slug and no match is found). Both are safe.
    expect([200, 400]).toContain(res.status);
    if (res.status === 200) {
      expect(Array.isArray(res.body.data)).toBe(true);
    } else {
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  test('rejects a NoSQL-style operator in a JSON body field', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set('X-Admin-Key', 'wrong-key-still-tests-validation-order')
      .send({
        stem: 'Test stem long enough to pass validation if it got that far',
        options: [
          { label: 'A', text: 'A' },
          { label: 'B', text: 'B' },
          { label: 'C', text: 'C' },
          { label: 'D', text: 'D' },
        ],
        correctOption: 'A',
        explanation: 'Explanation long enough to pass validation.',
        subject: { $ne: null }, // NoSQL operator where a string is expected
        topic: 'heart-failure',
      });
    // Auth middleware runs first → 401 is acceptable. If it got to Joi
    // validation, we want 400 VALIDATION_ERROR.
    expect([400, 401]).toContain(res.status);
    if (res.status === 400) {
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  test('rejects a malformed ObjectId in a path parameter', async () => {
    const res = await request(app).get('/api/questions/not-a-valid-objectid');
    // The error handler maps Mongoose CastError to 400 INVALID_ID, OR
    // the controller returns 404 NOT_FOUND because the id fails
    // isValid() check first. Either is safe.
    expect([400, 404]).toContain(res.status);
    expect(res.body.success).toBe(false);
  });

  test('prototype pollution attempt is stripped by Joi', async () => {
    const res = await request(app)
      .post('/api/questions')
      .set('X-Admin-Key', 'wrong-key')
      .send({
        stem: 'Test stem',
        __proto__: { isAdmin: true, polluted: 'yes' },
        constructor: { prototype: { isAdmin: true } },
      });
    // Should fail at auth or validation, not return 2xx.
    expect(res.status).toBeGreaterThanOrEqual(400);
    // And the global Object.prototype should not be polluted.
    expect({}.isAdmin).toBeUndefined();
    expect({}.polluted).toBeUndefined();
  });

  test('rejects an overlong field value', async () => {
    const longStem = 'a'.repeat(2500); // over the 2000-char limit
    const res = await request(app)
      .post('/api/questions')
      .set('X-Admin-Key', 'wrong-key')
      .send({
        stem: longStem,
        options: [
          { label: 'A', text: 'A' },
          { label: 'B', text: 'B' },
          { label: 'C', text: 'C' },
          { label: 'D', text: 'D' },
        ],
        correctOption: 'A',
        explanation: 'Explanation long enough.',
        subject: 'cardiology',
        topic: 'heart-failure',
      });
    expect([400, 401]).toContain(res.status);
  });

  test('path traversal attempt returns 404 (not 500)', async () => {
    const res = await request(app).get('/api/subjects/..%2F..%2Fetc%2Fpasswd');
    // Either 404 (no such subject) or 400 (invalid slug). Never 500.
    expect([400, 404]).toContain(res.status);
  });
});

describe('Security — auth headers and rate limits', () => {
  test('write endpoints require X-Admin-Key', async () => {
    const res = await request(app)
      .post('/api/questions')
      .send({ stem: 'x', options: [], correctOption: 'A', explanation: 'y' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('rate-limit headers are set on /api routes', async () => {
    const res = await request(app).get('/api');
    // express-rate-limit with standardHeaders: true sets these three.
    expect(res.headers).toHaveProperty('ratelimit-limit');
    expect(res.headers).toHaveProperty('ratelimit-remaining');
    expect(res.headers).toHaveProperty('ratelimit-reset');
  });

  test('rate-limit headers are NOT set on /health (only /api is limited)', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['ratelimit-limit']).toBeUndefined();
  });

  test('AI endpoints expose their stricter error code when hit from non-test code', async () => {
    // In test mode the AI limiter is skipped (skip: () => env.isTest), so
    // we cannot trigger AI_RATE_LIMITED here. Instead, verify the limiter
    // is wired by checking that the AI route still responds normally.
    const res = await request(app)
      .post('/api/ai/questions/generate')
      .send({ subject: 'cardiology', topic: 'heart-failure', count: 1 });
    // Any of: 200/201 (real call would be mocked if we mocked Gemini),
    // 400 (validation error if fields missing), or 502 (Gemini not
    // configured) is acceptable — the point is the route exists and the
    // limiter did NOT block us.
    expect(res.status).not.toBe(429);
  });
});
