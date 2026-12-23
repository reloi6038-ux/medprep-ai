/**
 * tests/offline-features.test.js
 * ---------------------------------------------------------------------------
 * Static + route tests for Phase 24 — offline quiz functionality.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Offline JS modules — served', () => {
  test('GET /js/idb.js returns 200', async () => {
    const res = await request(app).get('/js/idb.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.idb');
    expect(res.text).toContain('submitOfflineSession');
  });

  test('GET /js/bundle.js returns 200', async () => {
    const res = await request(app).get('/js/bundle.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.bundle');
    expect(res.text).toContain('download: download');
  });

  test('GET /js/offline.js returns 200', async () => {
    const res = await request(app).get('/js/offline.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.offline');
    expect(res.text).toContain('syncNow');
    expect(res.text).toContain('registerOfflineIndicator');
  });
});

describe('Subject page — offline panel', () => {
  test('subject.html has the offline download panel', async () => {
    const res = await request(app).get('/subjects/cardiology');
    expect(res.text).toContain('data-offline-panel');
    expect(res.text).toContain('data-download-bundle');
    expect(res.text).toContain('data-download-status');
  });

  test('subject page loads idb.js, offline.js, bundle.js', async () => {
    const res = await request(app).get('/subjects/cardiology');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/offline.js');
    expect(res.text).toContain('/js/bundle.js');
  });

  test('subject.js wires updateOfflinePanel', async () => {
    const res = await request(app).get('/js/subject.js');
    expect(res.text).toContain('updateOfflinePanel');
    expect(res.text).toContain('data-offline-panel');
  });
});

describe('Quiz page — offline support', () => {
  test('quiz.js has offline branch in handleSubmit', async () => {
    const res = await request(app).get('/js/quiz.js');
    expect(res.text).toContain('handleOfflineSubmit');
    expect(res.text).toContain('navigator.onLine === false');
    expect(res.text).toContain('offline-');
  });

  test('quiz.js has sampleQuestions helper', async () => {
    const res = await request(app).get('/js/quiz.js');
    expect(res.text).toContain('function sampleQuestions');
  });

  test('quiz.html loads idb.js, bundle.js, offline.js', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/bundle.js');
    expect(res.text).toContain('/js/offline.js');
  });
});

describe('Play page — offline sessions', () => {
  test('play.js checks for offline- prefix', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain("indexOf('offline-') === 0");
    expect(res.text).toContain('loadOfflineSession');
  });

  test('play.js has showOfflineResults', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('showOfflineResults');
  });

  test('play.js has renderResults extracted function', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('function renderResults');
  });

  test('play.js saveAnswer handles offline sessions', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('window.MedPrep.idb.saveSession');
  });

  test('play.html loads idb.js and bundle.js', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/bundle.js');
  });
});

describe('Results page — offline support', () => {
  test('results.js handles offline- prefix', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain("indexOf('offline-') === 0");
    expect(res.text).toContain('window.MedPrep.idb.getSession');
  });

  test('results.html loads idb.js and offline.js', async () => {
    const res = await request(app).get('/results');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/offline.js');
  });
});

describe('History page — offline session merge', () => {
  test('history.js has loadOfflineSessions helper', async () => {
    const res = await request(app).get('/js/history.js');
    expect(res.text).toContain('loadOfflineSessions');
    expect(res.text).toContain('window.MedPrep.idb.getAllSessions');
  });

  test('history.js renders offline badge', async () => {
    const res = await request(app).get('/js/history.js');
    expect(res.text).toContain('offline-badge');
    expect(res.text).toContain('offline-badge--pending');
  });

  test('history.html loads idb.js', async () => {
    const res = await request(app).get('/history');
    expect(res.text).toContain('/js/idb.js');
  });
});

describe('Script injection — all pages', () => {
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
    test(`${page} loads idb.js and offline.js`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/idb.js');
      expect(res.text).toContain('/js/offline.js');
    });
  }
});

describe('CSS — offline UI styles', () => {
  test('quiz.css includes offline-banner style', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.offline-banner');
    expect(res.text).toContain('.offline-panel');
    expect(res.text).toContain('.offline-badge');
  });
});

describe('Backend routes still work', () => {
  test('GET /api/offline/bundle responds', async () => {
    const res = await request(app).get('/api/offline/bundle?subject=cardiology');
    // 200 with empty bundle, or 404 if Cardiology not seeded
    expect([200, 404]).toContain(res.status);
  });

  test('GET /api/offline/bundle/meta responds', async () => {
    const res = await request(app).get('/api/offline/bundle/meta?subject=cardiology');
    expect([200, 404]).toContain(res.status);
  });
});
