/**
 * tests/results-page.test.js
 * ---------------------------------------------------------------------------
 * Static + HTTP tests for Phase 21:
 *   - /results, /results/:id, /history, /mistakes pages
 *   - New asset files (results.css, results.js, history.js, mistakes.js)
 *   - CSP compliance (no inline scripts)
 *   - Nav injection hooks in chrome.js
 *   - play.html has the "View full results" button
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Results page', () => {
  test('GET /results returns HTML 200', async () => {
    const res = await request(app).get('/results');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('GET /results/:id returns HTML 200', async () => {
    const res = await request(app).get('/results/abcdef0123456789abcdef01');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('results page has all key elements', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-results-page');
    expect(res.text).toContain('data-results-ring');
    expect(res.text).toContain('data-results-score-value');
    expect(res.text).toContain('data-results-correct');
    expect(res.text).toContain('data-results-incorrect');
    expect(res.text).toContain('data-results-unanswered');
    expect(res.text).toContain('data-results-topic-bars');
    expect(res.text).toContain('data-results-recommendations');
    expect(res.text).toContain('data-results-review');
    expect(res.text).toContain('data-results-try-again');
  });

  test('results page has no inline scripts', async () => {
    const res = await request(app).get('/results');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('results page links its CSS and JS', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('/css/results.css');
    expect(res.text).toContain('/js/results.js');
    expect(res.text).toContain('/js/chrome.js');
  });
});

describe('History page', () => {
  test('GET /history returns HTML 200', async () => {
    const res = await request(app).get('/history');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('history page has key elements', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('data-history-page');
    expect(res.text).toContain('data-history-list');
    expect(res.text).toContain('data-history-empty');
    expect(res.text).toContain('data-history-pagination');
  });

  test('history page has no inline scripts', async () => {
    const res = await request(app).get('/history');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('history page links its JS', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('/js/history.js');
  });
});

describe('Mistakes page', () => {
  test('GET /mistakes returns HTML 200', async () => {
    const res = await request(app).get('/mistakes');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('mistakes page has filter controls and list', async () => {
    const res = await request(app).get('/mistakes');
    expect(res.text).toContain('data-mistakes-page');
    expect(res.text).toContain('data-mistake-filters');
    expect(res.text).toContain('data-filter-subject');
    expect(res.text).toContain('data-filter-topic');
    expect(res.text).toContain('data-mistakes-list');
    expect(res.text).toContain('data-mistakes-count');
  });

  test('mistakes page has no inline scripts', async () => {
    const res = await request(app).get('/mistakes');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('mistakes page links its JS', async () => {
    const res = await request(app).get('/mistakes');
    expect(res.text).toContain('/js/mistakes.js');
  });
});

describe('Phase 21 assets', () => {
  test('GET /css/results.css returns 200 with styles', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.score-ring');
    expect(res.text).toContain('.topic-bar');
    expect(res.text).toContain('.review-card');
    expect(res.text).toContain('.mistake-card');
  });

  test('GET /js/results.js returns 200', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderScore');
    expect(res.text).toContain('renderTopicBars');
    expect(res.text).toContain('renderReview');
  });

  test('GET /js/history.js returns 200', async () => {
    const res = await request(app).get('/js/history.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderList');
    expect(res.text).toContain('/api/exams/history');
  });

  test('GET /js/mistakes.js returns 200', async () => {
    const res = await request(app).get('/js/mistakes.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderMistakeCard');
    expect(res.text).toContain('/api/exams/mistakes');
  });
});

describe('Phase 21 — integration with play and nav', () => {
  test('play.html has "View full results" button', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('data-results-view-full');
  });

  test('play.js wires the "View full results" href', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('data-results-view-full');
    expect(res.text).toContain('/results?session=');
  });

  test('chrome.js injects History and Mistakes nav links', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('injectNavLinks');
    expect(res.text).toContain("a[href=\"/history\"]");
    expect(res.text).toContain("a[href=\"/mistakes\"]");
  });
});

describe('Route ordering — no conflicts', () => {
  test('GET /results and GET /api/exams/* return different content', async () => {
    const pageRes = await request(app).get('/results');
    const apiRes = await request(app).get('/api/exams/does-not-exist');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });

  test('GET /history and GET /api/exams/history return different content', async () => {
    const pageRes = await request(app).get('/history');
    const apiRes = await request(app).get('/api/exams/history');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    // API returns JSON (200 or 400 for missing anonymousId) — not HTML
    expect(apiRes.headers['content-type']).not.toMatch(/text\/html/);
  });
});
