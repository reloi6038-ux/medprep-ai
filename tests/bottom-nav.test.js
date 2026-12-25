/**
 * tests/bottom-nav.test.js
 * ---------------------------------------------------------------------------
 * Tests for the mobile bottom navigation bar.
 * Static checks — no browser execution.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Bottom nav — assets exist', () => {
  test('GET /js/bottom-nav.js returns 200', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('GET /css/bottom-nav.css returns 200', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });

  test('bottom-nav.js exposes the API', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.text).toContain('MedPrep.bottomNav');
    expect(res.text).toContain('render: render');
    expect(res.text).toContain('activeTabId: activeTabId');
    expect(res.text).toContain('TABS: TABS');
  });

  test('bottom-nav.js has all 4 tabs', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.text).toContain("id: 'home'");
    expect(res.text).toContain("id: 'subjects'");
    expect(res.text).toContain("id: 'practise'");
    expect(res.text).toContain("id: 'history'");
    expect(res.text).toContain("label: 'Home'");
    expect(res.text).toContain("label: 'Subjects'");
    expect(res.text).toContain("label: 'Practise'");
    expect(res.text).toContain("label: 'History'");
  });

  test('bottom-nav.js has a match function per tab', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    const matches = res.text.match(/match: function/g) || [];
    expect(matches.length).toBe(4);
  });

  test('bottom-nav.js uses correct tab hrefs', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.text).toContain("href: '/'");
    expect(res.text).toContain("href: '/subjects'");
    expect(res.text).toContain("href: '/quiz'");
    expect(res.text).toContain("href: '/history'");
  });

  test('bottom-nav.js renders a semantic nav with aria-label', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.text).toContain("createElement('nav')");
    expect(res.text).toContain("aria-label', 'Primary mobile navigation'");
  });

  test('bottom-nav.js adds has-bottom-nav class to body', async () => {
    const res = await request(app).get('/js/bottom-nav.js');
    expect(res.text).toContain("classList.add('has-bottom-nav')");
  });
});

describe('Bottom nav — CSS', () => {
  test('bottom-nav.css hides the bar by default (desktop)', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/\.bottom-nav\s*\{\s*display:\s*none/);
  });

  test('bottom-nav.css enables the bar in a mobile media query', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/@media \(max-width: 767\.98px\)[\s\S]*\.bottom-nav\s*\{[\s\S]*display:\s*block/);
  });

  test('bottom-nav uses safe-area-inset-bottom', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toContain('env(safe-area-inset-bottom');
  });

  test('bottom-nav has fixed positioning anchored to bottom', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/position:\s*fixed/);
    expect(res.text).toMatch(/bottom:\s*0/);
  });

  test('body gets bottom padding when has-bottom-nav is set', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/body\.has-bottom-nav\s*\{[\s\S]*padding-bottom:/);
  });

  test('bottom-nav CSS supports dark mode', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toContain("[data-theme='dark'] .bottom-nav");
  });

  test('active tab has a top indicator pill', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/\.bottom-nav__link--active::before/);
  });

  test('nav link has focus-visible outline', async () => {
    const res = await request(app).get('/css/bottom-nav.css');
    expect(res.text).toMatch(/\.bottom-nav__link:focus-visible/);
    expect(res.text).toMatch(/outline:/);
  });
});

describe('Bottom nav — HTML injection', () => {
  const pages = [
    '/',
    '/subjects',
    '/subjects/cardiology',
    '/quiz',
    '/play',
    '/results',
    '/history',
    '/mistakes',
    '/assistant',
    '/flashcards',
    '/notes',
    '/notes/any',
    '/admin',
    '/dashboard',
    '/calculators',
    '/labs',
  ];

  for (const page of pages) {
    test(`${page} loads bottom-nav.js and bottom-nav.css`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/bottom-nav.js');
      expect(res.text).toContain('bottom-nav.css');
    });

    test(`${page} loads bottom-nav.js AFTER chrome.js`, async () => {
      const res = await request(app).get(page);
      const chromePos = res.text.indexOf('/js/chrome.js');
      const navPos = res.text.indexOf('/js/bottom-nav.js');
      expect(chromePos).toBeGreaterThan(0);
      expect(navPos).toBeGreaterThan(chromePos);
    });
  }
});

describe('Bottom nav — service worker', () => {
  test('service worker caches bottom-nav assets', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/css/bottom-nav.css'");
    expect(res.text).toContain("'/js/bottom-nav.js'");
  });

  test('service worker CACHE_VERSION is v5', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('medprep-v5');
  });
});
