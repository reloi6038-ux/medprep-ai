/**
 * tests/landing.test.js
 * ---------------------------------------------------------------------------
 * Static + HTTP tests for the Phase 17 landing page.
 *
 * These verify the HTML structure served at GET / and that the new static
 * assets are reachable. JavaScript execution is not exercised — that is
 * covered manually by loading the page in a browser.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Landing page — sections', () => {
  test('GET / serves the landing page with all major sections', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('id="features"');
    expect(res.text).toContain('id="subjects"');
    expect(res.text).toContain('id="how-it-works"');
  });

  test('hero stats show the count-up markers', async () => {
    const res = await request(app).get('/');
    expect(res.text).toMatch(/data-count="51"/);
    expect(res.text).toMatch(/data-count="4"/);
    expect(res.text).toMatch(/data-count="0"/);
  });

  test('features section lists all six feature cards', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('AI-Powered Questions');
    expect(res.text).toContain('Timed Exam Simulations');
    expect(res.text).toContain('Flashcards for Rapid Revision');
    expect(res.text).toContain('Works Offline');
    expect(res.text).toContain('Mistake Review');
    expect(res.text).toContain('AI Revision Notes');
  });

  test('how it works lists three numbered steps', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('Pick a subject and topic');
    expect(res.text).toContain('Practise or simulate an exam');
    expect(res.text).toContain('Review and improve');
  });

  test('disclaimer banner is present with the educational-use notice', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('Educational use only');
    expect(res.text).toContain('not a clinical decision-support system');
  });

  test('subjects section renders a dynamic grid container', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('data-subjects-grid');
    expect(res.text).toContain('data-subjects-total');
    // Should start with skeleton placeholders until JS runs
    expect(res.text).toContain('subject-card--skeleton');
  });
});

describe('Landing page — navigation', () => {
  test('theme toggle button exists with the right hooks', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('data-theme-toggle');
    expect(res.text).toContain('aria-label="Toggle dark mode"');
    // Both icons present, CSS toggles their visibility
    expect(res.text).toContain('icon-moon');
    expect(res.text).toContain('icon-sun');
  });

  test('mobile menu button exists with aria attributes', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('data-menu-toggle');
    expect(res.text).toContain('aria-expanded="false"');
    expect(res.text).toContain('aria-controls="primary-nav"');
  });

  test('primary nav contains the three landing links', async () => {
    const res = await request(app).get('/');
    expect(res.text).toMatch(/href="#features"/);
    expect(res.text).toMatch(/href="#subjects"/);
    expect(res.text).toMatch(/href="#how-it-works"/);
  });

  test('footer has multiple columns including Legal and Resources', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('site-footer__grid');
    expect(res.text).toContain('Resources');
    expect(res.text).toContain('Legal');
  });
});

describe('Landing page — static assets', () => {
  test('GET /css/landing.css returns 200 with text/css', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.feature-grid');
    expect(res.text).toContain('.subject-card');
  });

  test('GET /js/home.js returns 200 with javascript content type', async () => {
    const res = await request(app).get('/js/home.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('wireThemeToggle');
    expect(res.text).toContain('loadSubjects');
  });

  test('index.html links landing.css and home.js', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('/css/landing.css');
    expect(res.text).toContain('/js/home.js');
  });
});

describe('Mobile menu (Phase 25.6)', () => {
  test('landing.css mobile media query sets display: flex on .site-nav__list', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).toMatch(/\.site-nav__list\s*\{[^}]*display:\s*flex/);
  });

  test('landing.css does not hide .site-nav__list', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).not.toMatch(/\.site-nav__list\s*\{[^}]*display:\s*none/);
  });

  test('landing.css loads after components.css on every page', async () => {
    const pages = ['/', '/subjects', '/subjects/cardiology', '/quiz', '/play', '/history'];
    for (const p of pages) {
      const res = await request(app).get(p);
      const componentsPos = res.text.indexOf('/css/components.css');
      const landingPos = res.text.indexOf('/css/landing.css');
      expect(landingPos).toBeGreaterThan(componentsPos);
    }
  });

  test('mobile menu toggle and nav targets exist on every page with a nav', async () => {
    const pages = [
      '/',
      '/subjects',
      '/subjects/cardiology',
      '/quiz',
      '/history',
      '/mistakes',
      '/assistant',
      '/flashcards',
      '/notes',
    ];
    for (const p of pages) {
      const res = await request(app).get(p);
      expect(res.text).toContain('data-menu-toggle');
      expect(res.text).toContain('id="primary-nav"');
    }
  });
});
