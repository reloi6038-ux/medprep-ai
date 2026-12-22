/**
 * tests/pwa.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 23 — PWA implementation.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('PWA manifest', () => {
  test('GET /manifest.json returns 200 with manifest content type', async () => {
    const res = await request(app).get('/manifest.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/manifest\+json|application\/json/);
  });

  test('manifest has the required fields', async () => {
    const res = await request(app).get('/manifest.json');
    expect(res.body.name).toBeTruthy();
    expect(res.body.short_name).toBeTruthy();
    expect(res.body.start_url).toBeTruthy();
    expect(res.body.display).toBe('standalone');
    expect(res.body.icons).toBeInstanceOf(Array);
    expect(res.body.icons.length).toBeGreaterThanOrEqual(1);
  });

  test('manifest icons are reachable', async () => {
    const res = await request(app).get('/manifest.json');
    const icons = res.body.icons || [];
    for (const icon of icons) {
      const iconRes = await request(app).get(icon.src);
      expect(iconRes.status).toBe(200);
    }
  });

  test('manifest shortcuts point to valid routes', async () => {
    const res = await request(app).get('/manifest.json');
    const shortcuts = res.body.shortcuts || [];
    expect(shortcuts.length).toBeGreaterThanOrEqual(1);
    for (const shortcut of shortcuts) {
      // url may have query string — strip it
      const path = shortcut.url.split('?')[0];
      const shortcutRes = await request(app).get(path);
      expect(shortcutRes.status).toBe(200);
    }
  });
});

describe('Service worker', () => {
  test('GET /service-worker.js returns 200 with javascript content type', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('service worker declares the Service-Worker-Allowed header', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.headers['service-worker-allowed']).toBe('/');
  });

  test('service worker sets Cache-Control no-cache', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  test('service worker handles install, activate, and fetch events', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("addEventListener('install'");
    expect(res.text).toContain("addEventListener('activate'");
    expect(res.text).toContain("addEventListener('fetch'");
  });

  test('service worker caches the app shell', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('APP_SHELL');
    expect(res.text).toContain("'/'");
    expect(res.text).toContain('/css/tokens.css');
    expect(res.text).toContain('/js/api.js');
    expect(res.text).toContain('/offline.html');
  });

  test('service worker bypasses /api/ requests', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("url.pathname.startsWith('/api/')");
  });

  test('service worker uses offline.html as the navigation fallback', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("caches.match('/offline.html')");
  });
});

describe('Offline page', () => {
  test('GET /offline.html returns 200', async () => {
    const res = await request(app).get('/offline.html');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('offline.html mentions offline mode and the retry action', async () => {
    const res = await request(app).get('/offline.html');
    expect(res.text).toMatch(/offline/i);
    expect(res.text).toContain('Try again');
  });
});

describe('PWA meta tags on every page', () => {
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
  ];

  for (const page of pages) {
    test(`${page} links /manifest.json and loads /js/pwa.js`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('rel="manifest"');
      expect(res.text).toContain('href="/manifest.json"');
      expect(res.text).toContain('/js/pwa.js');
    });

    test(`${page} has apple-mobile-web-app meta tags`, async () => {
      const res = await request(app).get(page);
      expect(res.text).toContain('apple-mobile-web-app-capable');
      expect(res.text).toContain('apple-touch-icon');
    });
  }
});

describe('PWA assets', () => {
  test('GET /icons/icon.svg returns 200', async () => {
    const res = await request(app).get('/icons/icon.svg');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/svg\+xml/);
  });

  test('GET /js/pwa.js returns 200', async () => {
    const res = await request(app).get('/js/pwa.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('registerServiceWorker');
    expect(res.text).toContain('beforeinstallprompt');
  });

  test('components.css has PWA banner styles', async () => {
    const res = await request(app).get('/css/components.css');
    expect(res.status).toBe(200);
    expect(res.text).toContain('.pwa-install-banner');
    expect(res.text).toContain('.pwa-update-toast');
  });
});
