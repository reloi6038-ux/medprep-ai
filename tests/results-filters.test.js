/**
 * tests/results-filters.test.js
 * ---------------------------------------------------------------------------
 * Tests for the results filter feature (Phase 26.7).
 * Pure markup + asset tests — no database needed.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Results filters — markup', () => {
  test('results page has the filter bar', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-review-filters');
    expect(res.text).toContain('data-filter-status="all"');
    expect(res.text).toContain('data-filter-status="correct"');
    expect(res.text).toContain('data-filter-status="incorrect"');
    expect(res.text).toContain('data-filter-status="unanswered"');
    expect(res.text).toContain('data-topic-chip-row');
    expect(res.text).toContain('data-topic-filter');
    expect(res.text).toContain('data-review-empty');
    expect(res.text).toContain('data-review-reset');
  });

  test('results page has live count badges', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-count-all');
    expect(res.text).toContain('data-count-correct');
    expect(res.text).toContain('data-count-incorrect');
    expect(res.text).toContain('data-count-unanswered');
  });

  test('default active tab is "all"', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toMatch(/review-filter-tab--active[^>]*data-filter-status="all"/);
    expect(res.text).toMatch(/data-filter-status="all"[^>]*aria-selected="true"/);
  });
});

describe('Results filters — styles', () => {
  test('results.css has filter styles', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toContain('.review-filters');
    expect(res.text).toContain('.review-filter-tabs');
    expect(res.text).toContain('.review-filter-tab');
    expect(res.text).toContain('.review-filter-tab--active');
    expect(res.text).toContain('.review-filter-tab__count');
    expect(res.text).toContain('.topic-chip-row');
    expect(res.text).toContain('.topic-chip');
    expect(res.text).toContain('.topic-chip--active');
    expect(res.text).toContain('.review-empty');
  });

  test('results.css has mobile-first layout (filter tabs scroll, chips scroll)', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.review-filter-tabs\s*\{[^}]*overflow-x:\s*auto/);
    expect(res.text).toMatch(/\.topic-chip-row\s*\{[^}]*overflow-x:\s*auto/);
    expect(res.text).toMatch(/\.review-filter-tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(res.text).toMatch(/\.topic-chip-row\s*\{[^}]*flex-wrap:\s*nowrap/);
  });
});

describe('Results filters — JS wiring', () => {
  test('results.js has the filter pipeline functions', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('function applyFilters');
    expect(res.text).toContain('function wireReviewFilters');
    expect(res.text).toContain('function updateFilterCounts');
    expect(res.text).toContain('function populateTopicFilter');
    expect(res.text).toContain('function questionStatus');
  });

  test('results.js has the filter state object', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('filterState');
    expect(res.text).toContain("filterStatus: 'all'");
    expect(res.text).toContain("filterTopic: ''");
  });

  test('results.js wires the filters before loading data', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toMatch(/wireReviewFilters\(\);\s*load\(\);/);
  });

  test('results.js wires the reset button', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('data-review-reset');
  });

  test('results.js preserves original question numbers via originalIndex', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('originalIndex');
  });
});

describe('Results filters — existing hooks preserved', () => {
  test('results page still has all original elements', async () => {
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

  test('results page still has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/results');
    expect(res.text).not.toMatch(/<script>/);
  });
});

