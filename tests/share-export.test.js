/**
 * tests/share-export.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 26.17 — share results + export CSV.
 * Static checks + pure function tests (no DOM).
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Share + export — assets exist', () => {
  test('GET /js/share.js returns 200', async () => {
    const res = await request(app).get('/js/share.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('GET /js/export-csv.js returns 200', async () => {
    const res = await request(app).get('/js/export-csv.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('share.js exposes MedPrep.share API', async () => {
    const res = await request(app).get('/js/share.js');
    expect(res.text).toContain('MedPrep.share');
    expect(res.text).toContain('copy: copy');
    expect(res.text).toContain('shareOrCopy: shareOrCopy');
    expect(res.text).toContain('shareUrl: shareUrl');
  });

  test('export-csv.js exposes MedPrep.csv API', async () => {
    const res = await request(app).get('/js/export-csv.js');
    expect(res.text).toContain('MedPrep.csv');
    expect(res.text).toContain('toCsv: toCsv');
    expect(res.text).toContain('download: download');
  });

  test('share.js uses navigator.share with clipboard fallback', async () => {
    const res = await request(app).get('/js/share.js');
    expect(res.text).toContain('navigator.share');
    expect(res.text).toContain('navigator.clipboard');
    expect(res.text).toContain('execCommand');
  });

  test('share.js handles AbortError as non-error', async () => {
    const res = await request(app).get('/js/share.js');
    expect(res.text).toContain("err.name === 'AbortError'");
  });

  test('export-csv.js escapes CSV cells per RFC 4180', async () => {
    const res = await request(app).get('/js/export-csv.js');
    expect(res.text).toContain('escapeCell');
    expect(res.text).toContain('replace(/"/g');
    expect(res.text).toContain('RFC 4180');
  });

  test('export-csv.js guards against CSV injection', async () => {
    const res = await request(app).get('/js/export-csv.js');
    expect(res.text).toContain('CSV injection');
    expect(res.text).toContain("'/^[=+\\-@\\t]/");
  });

  test('export-csv.js prepends UTF-8 BOM for Excel', async () => {
    const res = await request(app).get('/js/export-csv.js');
    expect(res.text).toContain('\\uFEFF');
  });
});

describe('Share + export — results page', () => {
  test('results page has the Copy link button (session header)', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('data-share-results');
    expect(res.text).toContain('session-header__share');
    expect(res.text).toContain('aria-label="Copy link to these results"');
  });

  test('results page has the Share button (actions footer)', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toMatch(/class="btn btn-secondary"[^>]*data-share-results/);
    expect(res.text).toMatch(/data-share-results[\s\S]{0,200}Share/);
  });

  test('results page loads share.js', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('/js/share.js');
  });

  test('results.css has share button styles', async () => {
    const res = await request(app).get('/css/results.css');
    expect(res.text).toContain('.session-header__title-row');
    expect(res.text).toContain('.session-header__share');
  });

  test('results.js wires the share button', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('function wireShare');
    expect(res.text).toContain('data-share-results');
    expect(res.text).toContain('shareUrl');
  });
});

describe('Share + export — history page', () => {
  test('history page has the Export CSV button', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('data-export-csv');
    expect(res.text).toContain('Export CSV');
  });

  test('history page has split page header', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('page-header--split');
  });

  test('history page loads export-csv.js', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('/js/export-csv.js');
  });

  test('history.js has wireExport + collectAllSessionsForExport', async () => {
    const res = await request(app).get('/js/history.js');
    expect(res.text).toContain('function wireExport');
    expect(res.text).toContain('collectAllSessionsForExport');
    expect(res.text).toContain('data-export-csv');
  });

  test('history.js builds CSV columns for date/mode/subject/score', async () => {
    const res = await request(app).get('/js/history.js');
    expect(res.text).toContain("label: 'Date'");
    expect(res.text).toContain("label: 'Mode'");
    expect(res.text).toContain("label: 'Subject'");
    expect(res.text).toContain("label: 'Score %'");
  });
});

describe('Share + export — HTML injection', () => {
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
    test(`${page} loads share.js and export-csv.js`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/share.js');
      expect(res.text).toContain('/js/export-csv.js');
    });
  }
});

describe('Share + export — service worker', () => {
  test('service worker caches share.js and export-csv.js', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/js/share.js'");
    expect(res.text).toContain("'/js/export-csv.js'");
  });

  test('service worker CACHE_VERSION is v7', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('medprep-v7');
  });
});
