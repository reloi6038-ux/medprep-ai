/**
 * tests/app.test.js
 * ---------------------------------------------------------------------------
 * Smoke tests for the Express app from Phase 3.
 *
 * Supertest boots the Express app in-memory (no TCP port). The listener in
 * server.js is never touched, so tests are fast and can run in parallel.
 * ---------------------------------------------------------------------------
 */

const request = require('supertest');
const app = require('../app');
const pkg = require('../package.json');

describe('Express app — Phase 3 smoke tests', () => {
  test('GET /health returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.version).toBe(pkg.version);
    expect(typeof res.body.timestamp).toBe('string');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  test('GET / returns app metadata JSON', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('MedPrep AI');
    expect(res.body.version).toBe(pkg.version);
    expect(res.body.endpoints).toBeDefined();
    expect(res.body.endpoints.health).toBe('/health');
  });

  test('GET /api returns API root message', async () => {
    const res = await request(app).get('/api');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
  });

  test('unknown /api route returns structured 404 JSON', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('unknown non-API route returns plain-text 404', async () => {
    const res = await request(app).get('/not-a-page');
    expect(res.status).toBe(404);
    expect(res.text).toBe('Not Found');
  });

  test('helmet security headers are present', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('CORS header is set', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['access-control-allow-origin']).toBeDefined();
  });

  test('invalid JSON body returns 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/echo')
      .set('Content-Type', 'application/json')
      .send('{ "broken": ');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  test('favicon returns 204 (no 404 noise)', async () => {
    const res = await request(app).get('/favicon.ico');
    expect(res.status).toBe(204);
  });
});
