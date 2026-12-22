/**
 * tests/frontend.test.js
 * ---------------------------------------------------------------------------
 * Smoke tests for the Phase 16 frontend foundation.
 *
 * Verifies:
 *   - GET / serves the HTML shell
 *   - All CSS files are served with the right content type
 *   - Both JS modules are served
 *   - Health and API endpoints still respond with JSON
 *   - Unknown paths still return 404
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Frontend — HTML shell', () => {
  test('GET / returns HTML with 200', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('index.html contains the expected shell elements', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('<!doctype html>');
    expect(res.text).toContain('<title>MedPrep AI');
    expect(res.text).toContain('Learn. Practise. Test.');
    expect(res.text).toContain('Skip to main content');
    expect(res.text).toContain('/css/tokens.css');
    expect(res.text).toContain('/js/storage.js');
    expect(res.text).toContain('/js/api.js');
  });

  test('GET / references the external theme bootstrap script', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('<script src="/js/theme-bootstrap.js"></script>');
  });

  test('GET /js/theme-bootstrap.js returns 200 with theme logic', async () => {
    const res = await request(app).get('/js/theme-bootstrap.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('medprep.theme');
    expect(res.text).toContain('prefers-color-scheme');
  });

  test('index.html has no inline <script> tags (CSP compliance)', async () => {
    const res = await request(app).get('/');
    // Helmet's default CSP is `script-src 'self'` which blocks inline scripts.
    // This test prevents regressions — all scripts must be external files.
    expect(res.text).not.toMatch(/<script>/);
  });

  test('helmet security headers still apply on /', async () => {
    const res = await request(app).get('/');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('Frontend — CSS files', () => {
  const files = ['tokens.css', 'themes.css', 'base.css', 'components.css'];

  for (const file of files) {
    test(`GET /css/${file} returns 200 with text/css`, async () => {
      const res = await request(app).get(`/css/${file}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/css/);
      expect(res.text.length).toBeGreaterThan(50);
    });
  }
});

describe('Frontend — JS modules', () => {
  test('GET /js/storage.js returns 200', async () => {
    const res = await request(app).get('/js/storage.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.storage');
  });

  test('GET /js/api.js returns 200', async () => {
    const res = await request(app).get('/js/api.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.api');
    expect(res.text).toContain('X-Anonymous-Id');
  });
});

describe('Frontend — unchanged API behaviour', () => {
  test('GET /health still returns JSON', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.status).toBe('ok');
  });

  test('GET /api still returns JSON metadata', async () => {
    const res = await request(app).get('/api');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.success).toBe(true);
  });

  test('GET /api/does-not-exist still returns JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('GET /nonexistent returns 404 (not HTML)', async () => {
    const res = await request(app).get('/nonexistent-page');
    expect(res.status).toBe(404);
    // notFoundHandler returns plain text for non-API paths
    expect(res.headers['content-type']).toMatch(/text\/plain/);
  });
});
