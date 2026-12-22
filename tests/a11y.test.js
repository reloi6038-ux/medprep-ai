/**
 * tests/a11y.test.js
 * ---------------------------------------------------------------------------
 * Structural accessibility checks against the served HTML.
 *
 * These assert that every page includes:
 *   - lang attribute
 *   - exactly one h1
 *   - skip link
 *   - <main id="main">
 *   - <header> and <footer>
 *   - labelled nav and theme toggle
 *   - focus-visible CSS
 *   - prefers-reduced-motion support
 *   - alt on images
 *   - labels or aria-label on inputs
 *
 * Not a full axe-core audit — see docs/TESTING.md for manual browser checks.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

const PAGES = [
  { url: '/', name: 'landing' },
  { url: '/subjects', name: 'subjects' },
  { url: '/subjects/cardiology', name: 'subject detail' },
  { url: '/quiz', name: 'quiz setup' },
  { url: '/play', name: 'play' },
  { url: '/results', name: 'results' },
  { url: '/history', name: 'history' },
  { url: '/mistakes', name: 'mistakes' },
  { url: '/assistant', name: 'assistant' },
  { url: '/flashcards', name: 'flashcards' },
  { url: '/notes', name: 'notes' },
  { url: '/notes/any-slug', name: 'note reader' },
  { url: '/admin', name: 'admin' },
];

describe('A11y — document-level checks on every page', () => {
  for (const page of PAGES) {
    test(`${page.name} (${page.url}) has lang attribute`, async () => {
      const res = await request(app).get(page.url);
      expect(res.status).toBe(200);
      expect(res.text).toMatch(/<html[^>]*\blang="en"/);
    });

    test(`${page.name} has exactly one <h1>`, async () => {
      const res = await request(app).get(page.url);
      const h1Matches = res.text.match(/<h1[\s>]/g) || [];
      expect(h1Matches.length).toBe(1);
    });

    test(`${page.name} has a skip link to #main`, async () => {
      const res = await request(app).get(page.url);
      expect(res.text).toContain('class="skip-link"');
      expect(res.text).toContain('href="#main"');
    });

    test(`${page.name} has <main id="main">`, async () => {
      const res = await request(app).get(page.url);
      expect(res.text).toMatch(/<main[^>]*\bid="main"/);
    });
  }
});

describe('A11y — landmarks', () => {
  test('landing page has header, nav, footer landmarks', async () => {
    const res = await request(app).get('/');
    expect(res.text).toMatch(/<header[^>]*class="site-header"/);
    expect(res.text).toMatch(/<nav[^>]*aria-label="Primary"/);
    expect(res.text).toMatch(/<footer[^>]*class="site-footer"/);
  });

  test('all pages have the primary nav with an accessible name', async () => {
    for (const page of PAGES) {
      const res = await request(app).get(page.url);
      // Landing, subjects, etc. have the nav; admin has minimal chrome but still has header
      expect(res.text).toMatch(/<nav[^>]*aria-label=/);
    }
  });

  test('theme toggle button has aria-label', async () => {
    for (const page of PAGES) {
      const res = await request(app).get(page.url);
      expect(res.text).toContain('aria-label="Toggle dark mode"');
    }
  });

  test('mobile menu toggle has aria-controls and aria-expanded', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('data-menu-toggle');
    expect(res.text).toContain('aria-controls="primary-nav"');
    expect(res.text).toContain('aria-expanded="false"');
  });
});

describe('A11y — images have alt', () => {
  test('every <img> has an alt attribute (may be empty for decorative)', async () => {
    for (const page of PAGES) {
      const res = await request(app).get(page.url);
      const imgTags = res.text.match(/<img\b[^>]*>/g) || [];
      for (const tag of imgTags) {
        expect(tag).toMatch(/\balt=/);
      }
    }
  });
});

describe('A11y — form controls are labelled', () => {
  test('quiz form inputs have labels or aria-label', async () => {
    const res = await request(app).get('/quiz');
    // Count input labels — every radio/input should sit inside <label> or have aria-label
    expect(res.text).toMatch(/<label[^>]*>[\s\S]*?<input/);
    // The count input has aria-label="Number of questions"
    expect(res.text).toContain('aria-label="Number of questions"');
    expect(res.text).toContain('aria-label="Duration in minutes"');
  });

  test('assistant composer input has a label', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).toContain('for="question-input"');
    expect(res.text).toContain('id="question-input"');
  });

  test('admin login input has aria-label', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('aria-label="Admin key"');
  });

  test('flashcards and notes filters use labels', async () => {
    for (const path of ['/flashcards', '/notes']) {
      const res = await request(app).get(path);
      expect(res.text).toContain('class="filter-field"');
      expect(res.text).toContain('class="filter-field__label"');
    }
  });
});

describe('A11y — CSS support', () => {
  test('base.css defines :focus-visible outline', async () => {
    const res = await request(app).get('/css/base.css');
    expect(res.text).toContain(':focus-visible');
    expect(res.text).toContain('outline:');
  });

  test('base.css respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/base.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });

  test('landing.css disables animations under prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });

  test('tokens.css defines a dark theme via data-theme selector', async () => {
    const res = await request(app).get('/css/themes.css');
    expect(res.text).toContain("[data-theme='dark']");
  });
});
