/**
 * tests/celebrate.test.js
 * ---------------------------------------------------------------------------
 * Tests for the success animations feature (Phase 26.13).
 * Pure static checks — no DOM execution.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');

describe('Celebrate — assets exist', () => {
  test('GET /js/celebrate.js returns 200', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('GET /css/celebrate.css returns 200', async () => {
    const res = await request(app).get('/css/celebrate.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });

  test('celebrate.js exposes the expected API', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.text).toContain('MedPrep.celebrate');
    expect(res.text).toContain('confetti: confetti');
    expect(res.text).toContain('sparkle: sparkle');
    expect(res.text).toContain('celebrateForScore: celebrateForScore');
    expect(res.text).toContain('showBadge: showBadge');
  });

  test('celebrate.css has all required classes', async () => {
    const res = await request(app).get('/css/celebrate.css');
    expect(res.text).toContain('.confetti-canvas');
    expect(res.text).toContain('.celebrate-sparkle');
    expect(res.text).toContain('.celebrate-badge');
    expect(res.text).toContain('.celebrate-badge__inner');
    expect(res.text).toContain('.celebrate-badge__text');
  });

  test('celebrate.css respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/celebrate.css');
    expect(res.text).toContain('prefers-reduced-motion');
    expect(res.text).toMatch(/\.confetti-canvas[\s\S]{0,100}display:\s*none/);
  });

  test('celebrate.css has print styles', async () => {
    const res = await request(app).get('/css/celebrate.css');
    expect(res.text).toContain('@media print');
  });
});

describe('Celebrate — thresholds', () => {
  test('celebrate.js has 100% → perfect path', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.text).toContain('pct >= 100');
    expect(res.text).toContain("return 'perfect'");
  });

  test('celebrate.js has 90% → excellent path', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.text).toContain('pct >= 90');
    expect(res.text).toContain("return 'excellent'");
  });

  test('celebrate.js has 70% → pass path', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.text).toContain('pct >= 70');
    expect(res.text).toContain("return 'pass'");
  });

  test('celebrate.js returns "none" for low scores', async () => {
    const res = await request(app).get('/js/celebrate.js');
    expect(res.text).toContain("return 'none'");
  });

  test('perfect path triggers confetti + sparkle + badge', async () => {
    const res = await request(app).get('/js/celebrate.js');
    const perfectSection = res.text.match(/pct >= 100[\s\S]{0,400}/);
    expect(perfectSection).toBeTruthy();
    expect(perfectSection[0]).toContain('confetti(');
    expect(perfectSection[0]).toContain('sparkle(');
    expect(perfectSection[0]).toContain('showBadge(');
    expect(perfectSection[0]).toContain('Perfect!');
  });

  test('excellent path triggers sparkle + badge but NOT confetti', async () => {
    const res = await request(app).get('/js/celebrate.js');
    const excellentSection = res.text.match(/pct >= 90[\s\S]{0,400}/);
    expect(excellentSection).toBeTruthy();
    expect(excellentSection[0]).toContain('sparkle(');
    expect(excellentSection[0]).toContain('showBadge(');
    expect(excellentSection[0]).toContain('Excellent!');
    // Should NOT contain confetti in this branch
    // (confetti appears earlier in file for the perfect branch — use a stricter check)
    const excellentOnly = res.text.match(/pct >= 90([\s\S]{0,300})return 'excellent'/);
    expect(excellentOnly).toBeTruthy();
    expect(excellentOnly[1]).not.toContain('confetti(');
  });
});

describe('Celebrate — toast bounce', () => {
  test('toast.css has success-bounce animation', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toContain('toast-pop');
    expect(res.text).toContain('.toast--success.toast--visible');
    expect(res.text).toContain('@keyframes toast-pop');
  });

  test('toast bounce respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toMatch(/toast--success\.toast--visible[\s\S]{0,200}animation:\s*none/);
  });
});

describe('Celebrate — wiring in pages', () => {
  const pages = [
    '/',
    '/subjects',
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
    test(`${page} loads celebrate.js and celebrate.css`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/celebrate.js');
      expect(res.text).toContain('celebrate.css');
    });
  }

  test('play.js calls celebrateForScore on results', () => {
    const content = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'play.js'),
      'utf8'
    );
    expect(content).toContain('celebrateForScore');
    expect(content).toContain('MedPrep.celebrate');
  });

  test('results.js calls celebrateForScore on the dedicated results page', () => {
    const content = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'results.js'),
      'utf8'
    );
    expect(content).toContain('celebrateForScore');
    expect(content).toContain('MedPrep.celebrate');
  });
});

describe('Celebrate — service worker cache', () => {
  test('service worker caches celebrate assets', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/css/celebrate.css'");
    expect(res.text).toContain("'/js/celebrate.js'");
  });

  test('service worker CACHE_VERSION is v3', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('medprep-v3');
  });
});
