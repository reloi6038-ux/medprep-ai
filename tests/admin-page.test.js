/**
 * tests/admin-page.test.js
 * ---------------------------------------------------------------------------
 * Structural + asset tests for the admin page.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Admin page — structure', () => {
  test('GET /admin returns HTML 200', async () => {
    const res = await request(app).get('/admin');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('admin page has auth gate elements', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('data-admin-gate');
    expect(res.text).toContain('data-auth-form');
    expect(res.text).toContain('name="adminKey"');
    expect(res.text).toContain('data-auth-submit');
    expect(res.text).toContain('data-auth-error');
  });

  test('admin page has admin main content hidden by default', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toMatch(/data-admin-main[^>]*hidden/);
    expect(res.text).toContain('data-logout');
  });

  test('admin page has subjects section with form + list', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('data-subjects-section');
    expect(res.text).toContain('data-subject-form');
    expect(res.text).toContain('data-subjects-list');
    expect(res.text).toContain('data-subject-submit');
  });

  test('admin page has topics section with form + list', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('data-topics-section');
    expect(res.text).toContain('data-topic-form');
    expect(res.text).toContain('data-topics-list');
    expect(res.text).toContain('data-topic-subject');
    expect(res.text).toContain('data-topic-submit');
  });

  test('admin page is marked noindex', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('name="robots"');
    expect(res.text).toContain('content="noindex"');
  });

  test('admin page has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('admin page loads the expected scripts', async () => {
    const res = await request(app).get('/admin');
    expect(res.text).toContain('/js/theme-bootstrap.js');
    expect(res.text).toContain('/js/storage.js');
    expect(res.text).toContain('/js/api.js');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('/js/admin.js');
  });
});

describe('Admin page — assets', () => {
  test('GET /css/admin.css returns 200', async () => {
    const res = await request(app).get('/css/admin.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.admin-gate');
    expect(res.text).toContain('.admin-item');
    expect(res.text).toContain('.admin-form');
  });

  test('GET /js/admin.js returns 200', async () => {
    const res = await request(app).get('/js/admin.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('adminFetch');
    expect(res.text).toContain('/api/subjects');
    expect(res.text).toContain('/api/topics');
    expect(res.text).toContain('medprep.adminKey');
  });
});

describe('Admin route — integration', () => {
  test('GET /api/admin/verify is reachable (401 without key)', async () => {
    const res = await request(app).get('/api/admin/verify');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  test('POST /api/subjects is public (no key needed)', async () => {
    const res = await request(app)
      .post('/api/subjects')
      .send({ name: 'Admin Page Test ' + Date.now(), category: 'basic-sciences' });
    expect(res.status).toBe(201);
  });

  test('POST /api/topics is public (no key needed)', async () => {
    const res = await request(app)
      .post('/api/topics')
      .send({ name: 'Admin Page Topic Test ' + Date.now(), subject: 'cardiology' });
    // Either 201 (created) or 400 (subject slug not found) — not 401
    expect([201, 400]).toContain(res.status);
  });

  test('GET /admin and GET /api/subjects return different content types', async () => {
    const pageRes = await request(app).get('/admin');
    const apiRes = await request(app).get('/api/subjects');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });
});

describe('Nav injection', () => {
  test('chrome.js injects admin link when sessionStorage has adminKey', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('medprep.adminKey');
    expect(res.text).toContain("href='/admin'");
  });

  test('landing page footer has admin panel link', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('href="/admin"');
    expect(res.text).toContain('Admin panel');
  });
});


