/**
 * tests/subjects-page.test.js
 * ---------------------------------------------------------------------------
 * Static + HTTP tests for the Phase 18 subject browser.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Subjects page (browser)', () => {
  test('GET /subjects returns HTML with 200', async () => {
    const res = await request(app).get('/subjects');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('subjects page contains all key elements', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('Medical Subjects');
    expect(res.text).toContain('data-search-input');
    expect(res.text).toContain('data-category-tabs');
    expect(res.text).toContain('data-subjects-grid');
    expect(res.text).toContain('data-subjects-count');
    expect(res.text).toContain('breadcrumb');
  });

  test('subjects page has all 5 category tabs (including All)', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('data-category="all"');
    expect(res.text).toContain('data-category="basic-sciences"');
    expect(res.text).toContain('data-category="clinical-medicine"');
    expect(res.text).toContain('data-category="surgical-sciences"');
    expect(res.text).toContain('data-category="other-disciplines"');
  });

  test('subjects page links subjects.css, chrome.js and subjects.js', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('/css/subjects.css');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('/js/subjects.js');
  });
});

describe('Single subject page', () => {
  test('GET /subjects/cardiology returns HTML with 200', async () => {
    const res = await request(app).get('/subjects/cardiology');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('GET /subjects/any-arbitrary-slug returns HTML (JS validates)', async () => {
    const res = await request(app).get('/subjects/some-arbitrary-slug');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('single subject page contains all key elements', async () => {
    const res = await request(app).get('/subjects/cardiology');
    expect(res.text).toContain('data-breadcrumb-current');
    expect(res.text).toContain('data-subject-header');
    expect(res.text).toContain('data-topic-grid');
    expect(res.text).toContain('/js/subject.js');
  });

  test('single subject page loads chrome.js for theme toggle', async () => {
    const res = await request(app).get('/subjects/cardiology');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('data-theme-toggle');
  });
});

describe('Quiz placeholder page', () => {
  test('GET /quiz returns HTML with 200', async () => {
    const res = await request(app).get('/quiz');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('quiz placeholder mentions the quiz and links to /subjects', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toMatch(/Quiz/i);
    expect(res.text).toContain('/subjects');
  });
});

describe('Phase 18 assets', () => {
  test('GET /css/subjects.css returns 200', async () => {
    const res = await request(app).get('/css/subjects.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.topic-card');
    expect(res.text).toContain('.category-tab');
  });

  test('GET /js/chrome.js returns 200', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('wireThemeToggle');
    expect(res.text).toContain('wireMobileMenu');
  });

  test('GET /js/subjects.js returns 200', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('applyFilters');
    expect(res.text).toContain('loadSubjects');
  });

  test('GET /js/subject.js returns 200', async () => {
    const res = await request(app).get('/js/subject.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('getSlugFromPath');
    expect(res.text).toContain('loadSubject');
  });
});

describe('Landing page cards are now clickable', () => {
  test('home.js renders subject cards as links to /subjects/:slug', async () => {
    const res = await request(app).get('/js/home.js');
    expect(res.status).toBe(200);
    expect(res.text).toContain('href="/subjects/');
  });
});

describe('Route ordering — no conflicts', () => {
  test('GET /api/subjects still returns JSON', async () => {
    const res = await request(app).get('/api/subjects');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  test('GET /subjects and GET /api/subjects return different content types', async () => {
    const pageRes = await request(app).get('/subjects');
    const apiRes = await request(app).get('/api/subjects');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });

  test('GET /api/subjects/cardiology returns JSON, GET /subjects/cardiology returns HTML', async () => {
    const pageRes = await request(app).get('/subjects/cardiology');
    const apiRes = await request(app).get('/api/subjects/cardiology');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });
});

describe('Downloaded subjects visibility (Phase 26.8)', () => {
  test('subjects.html has a Downloaded filter tab', async () => {
    const res = await request(app).get('/subjects');
    expect(res.text).toContain('data-category="downloaded"');
    expect(res.text).toContain('Downloaded');
  });

  test('subjects.js has download tracking functions', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.text).toContain('loadDownloadedSlugs');
    expect(res.text).toContain('loadSubjectsFromCache');
    expect(res.text).toContain('downloadedSlugs');
  });

  test('subjects.js renders a download badge on cached cards', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.text).toContain('subject-card--downloaded');
    expect(res.text).toContain('subject-card__download-badge');
  });

  test('subjects.js handles the "downloaded" pseudo-category', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.text).toContain("activeCategory === 'downloaded'");
  });

  test('subjects.js shows offline notice in the count', async () => {
    const res = await request(app).get('/js/subjects.js');
    expect(res.text).toContain('Offline — showing');
  });

  test('subjects.css has download badge styles', async () => {
    const res = await request(app).get('/css/subjects.css');
    expect(res.text).toContain('.subject-card__download-badge');
    expect(res.text).toContain('.subject-card--downloaded');
  });

  test('subject.js has offline bundle fallback', async () => {
    const res = await request(app).get('/js/subject.js');
    expect(res.text).toContain('renderSubjectFromBundle');
    expect(res.text).toContain('getBundleFromCache');
  });

  test('subject.js falls back to bundle when API fails', async () => {
    const res = await request(app).get('/js/subject.js');
    expect(res.text).toMatch(/cachedBundle[\s\S]{0,100}renderSubjectFromBundle/);
  });
});
