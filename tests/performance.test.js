/**
 * tests/performance.test.js
 * ---------------------------------------------------------------------------
 * Performance regression guards. These are intentionally loose — they exist
 * to catch catastrophic regressions (a 10x slowdown, a 5 MB page), not to
 * enforce sub-100 ms latency. Real performance is measured in production with
 * DevTools / Lighthouse.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');

const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

describe('Performance — payload sizes', () => {
  test('landing page HTML is under 60 KB', async () => {
    const res = await request(app).get('/');
    expect(res.text.length).toBeLessThan(60_000);
  });

  test('quiz page HTML is under 40 KB', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text.length).toBeLessThan(40_000);
  });

  test('tokens.css is under 15 KB', async () => {
    const res = await request(app).get('/css/tokens.css');
    expect(res.text.length).toBeLessThan(15_000);
  });

  test('api.js is under 8 KB', async () => {
    const res = await request(app).get('/js/api.js');
    expect(res.text.length).toBeLessThan(8_000);
  });

  test('service-worker.js is under 12 KB', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text.length).toBeLessThan(12_000);
  });
});

describe('Performance — response times (very loose)', () => {
  test('/health responds in under 2 seconds', async () => {
    const start = Date.now();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  test('/ responds in under 2 seconds', async () => {
    const start = Date.now();
    await request(app).get('/');
    expect(Date.now() - start).toBeLessThan(2000);
  });

  test('static CSS responds in under 1 second', async () => {
    const start = Date.now();
    await request(app).get('/css/tokens.css');
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('Performance — compression headers', () => {
  test('compression middleware is installed in app.js', async () => {
    // Verify via source check — compression only kicks in for large enough
    // bodies, and supertest responses are small enough to skip it.
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'app.js'),
      'utf8'
    );
    expect(source).toContain("require('compression')");
    expect(source).toContain('app.use(compression(');
  });

  test('static assets set cache headers in production', async () => {
    // We can check that the source sets Cache-Control via setHeaders
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'app.js'),
      'utf8'
    );
    expect(source).toContain('Cache-Control');
  });
});

describe('Performance — JSON payload sanity', () => {
  const describeIfDb = hasDb ? describe : describe.skip;

  describeIfDb('API response size', () => {
    test('subjects list is under 100 KB', async () => {
      const res = await request(app).get('/api/subjects');
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body).length).toBeLessThan(100_000);
    });

    test('topics paginated list (limit 50) is under 100 KB', async () => {
      const res = await request(app).get('/api/topics?limit=50');
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body).length).toBeLessThan(100_000);
    });

    test('offline bundle meta is under 5 KB', async () => {
      const res = await request(app).get('/api/offline/bundle/meta?subject=cardiology');
      if (res.status === 200) {
        expect(JSON.stringify(res.body).length).toBeLessThan(5_000);
      }
    });
  });
});
