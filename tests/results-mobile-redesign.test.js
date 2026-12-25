/**
 * tests/results-mobile-redesign.test.js
 * ---------------------------------------------------------------------------
 * Verifies the Phase 26.15 redesign is in place:
 *   - results-container replaces container--medium
 *   - topic chips replace the <select>
 *   - tabs and chips scroll horizontally
 *   - session header stacks vertically
 *   - overflow-x: clip safety net
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Results mobile redesign — HTML structure', () => {
  test('results page uses the new results-container class', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('results-container');
    expect(res.text).not.toContain('container--medium');
  });

  test('topic filter is now a chip row (no <select> with data-filter-topic)', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-topic-chip-row');
    expect(res.text).toContain('topic-chip');
    expect(res.text).not.toContain('data-filter-topic');
    expect(res.text).not.toContain('review-filter-topic__select');
  });

  test('status tabs are marked as a horizontal scroll container', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-filter-tabs-scroll');
  });

  test('session header has no date sibling (date is inside info)', async () => {
    const res = await request(app).get('/results');
    // The date element should be inside session-header__info, not a sibling
    const infoStart = res.text.indexOf('session-header__info');
    const dateStart = res.text.indexOf('session-header__date');
    expect(infoStart).toBeGreaterThan(0);
    expect(dateStart).toBeGreaterThan(infoStart);
  });
});

describe('Results mobile redesign — CSS', () => {
  test('results-container has overflow-x: clip', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.results-container\s*\{[^}]*overflow-x:\s*clip/);
  });

  test('data-results-page has overflow-x: clip safety net', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\[data-results-page\]\s*\{[^}]*overflow-x:\s*clip/);
  });

  test('review-filter-tabs scrolls horizontally (overflow-x: auto, flex-wrap: nowrap)', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.review-filter-tabs\s*\{[^}]*overflow-x:\s*auto/);
    expect(res.text).toMatch(/\.review-filter-tabs\s*\{[^}]*flex-wrap:\s*nowrap/);
  });

  test('topic-chip-row scrolls horizontally', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.topic-chip-row\s*\{[^}]*overflow-x:\s*auto/);
    expect(res.text).toMatch(/\.topic-chip-row\s*\{[^}]*flex-wrap:\s*nowrap/);
  });

  test('review cards have word-break rules', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.review-card\s*\{[^}]*word-break:\s*break-word/);
    expect(res.text).toMatch(/\.review-card__stem\s*\{[^}]*word-break:\s*break-word/);
  });

  test('session-header is a single column (flex-direction: column)', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.session-header\s*\{[^}]*flex-direction:\s*column/);
  });
});

describe('Results mobile redesign — JS wiring', () => {
  test('results.js populates topic chips via data-topic-chip-row', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('data-topic-chip-row');
    expect(res.text).toContain('topic-chip');
    expect(res.text).toContain('data-topic-filter');
  });

  test('results.js no longer references the old select element', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).not.toContain('data-filter-topic');
    expect(res.text).not.toContain('review-filter-topic__select');
  });
});

describe('Results breadcrumb — horizontal layout (Phase 26.18)', () => {
  test('results.css defines .breadcrumb ol as a flex row', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.breadcrumb ol\s*\{[^}]*display:\s*flex/);
  });

  test('results.css removes default list-style on breadcrumb ol', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.breadcrumb ol\s*\{[^}]*list-style:\s*none/);
  });

  test('breadcrumb has slash separator via ::after', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.breadcrumb li:not\(:last-child\)::after/);
    expect(res.text).toMatch(/content:\s*'\/'/);
  });

  test('breadcrumb current page has emphasis styling', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/\.breadcrumb \[aria-current='page'\]/);
  });

  test('breadcrumb wraps gracefully on very narrow screens', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toMatch(/@media \(max-width: 480px\)[\s\S]{0,800}\.breadcrumb/);
  });
});
