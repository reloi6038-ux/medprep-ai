/**
 * tests/learning-ui.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 25 — flashcards UI, notes UI, clear local data.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Flashcards page', () => {
  test('GET /flashcards returns HTML 200', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('flashcards page has study UI', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.text).toContain('data-flashcards-page');
    expect(res.text).toContain('data-flashcard');
    expect(res.text).toContain('data-flashcard-front');
    expect(res.text).toContain('data-flashcard-back');
    expect(res.text).toContain('data-flashcard-flip');
    expect(res.text).toContain('data-flashcard-prev');
    expect(res.text).toContain('data-flashcard-next');
  });

  test('flashcards page has list view toggle', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.text).toContain('data-view-study');
    expect(res.text).toContain('data-view-list');
    expect(res.text).toContain('data-flashcard-list');
  });

  test('flashcards page has filters', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.text).toContain('data-filter-subject');
    expect(res.text).toContain('data-filter-topic');
    expect(res.text).toContain('data-load-cards');
  });

  test('flashcards page has no inline scripts', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('flashcards page loads required scripts', async () => {
    const res = await request(app).get('/flashcards');
    expect(res.text).toContain('/js/flashcards.js');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/offline.js');
    expect(res.text).toContain('/js/chrome.js');
  });
});

describe('Notes list page', () => {
  test('GET /notes returns HTML 200', async () => {
    const res = await request(app).get('/notes');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('notes page has list and filter elements', async () => {
    const res = await request(app).get('/notes');
    expect(res.text).toContain('data-notes-page');
    expect(res.text).toContain('data-notes-list');
    expect(res.text).toContain('data-notes-count');
    expect(res.text).toContain('data-notes-empty');
    expect(res.text).toContain('data-load-notes');
  });

  test('notes page has no inline scripts', async () => {
    const res = await request(app).get('/notes');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('notes page loads notes.js', async () => {
    const res = await request(app).get('/notes');
    expect(res.text).toContain('/js/notes.js');
  });
});

describe('Note reader page', () => {
  test('GET /notes/some-slug returns HTML 200', async () => {
    const res = await request(app).get('/notes/heart-failure-overview');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('note reader has expected elements', async () => {
    const res = await request(app).get('/notes/heart-failure-overview');
    expect(res.text).toContain('data-note-page');
    expect(res.text).toContain('data-note-title');
    expect(res.text).toContain('data-note-content');
    expect(res.text).toContain('data-note-keypoints');
    expect(res.text).toContain('data-breadcrumb-note');
  });

  test('note reader has no inline scripts', async () => {
    const res = await request(app).get('/notes/heart-failure-overview');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('note reader loads markdown.js and note.js', async () => {
    const res = await request(app).get('/notes/heart-failure-overview');
    expect(res.text).toContain('/js/markdown.js');
    expect(res.text).toContain('/js/note.js');
  });
});

describe('Phase 25 assets', () => {
  test('GET /css/flashcards.css returns 200', async () => {
    const res = await request(app).get('/css/flashcards.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.flashcard__inner');
    expect(res.text).toContain('rotateY(180deg)');
    expect(res.text).toContain('backface-visibility');
  });

  test('GET /css/notes.css returns 200', async () => {
    const res = await request(app).get('/css/notes.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.note-item');
    expect(res.text).toContain('.note-article');
    expect(res.text).toContain('.note-keypoints');
  });

  test('GET /js/flashcards.js returns 200', async () => {
    const res = await request(app).get('/js/flashcards.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('flip');
    expect(res.text).toContain('navigate');
    expect(res.text).toContain('getFlashcards');
  });

  test('GET /js/notes.js returns 200', async () => {
    const res = await request(app).get('/js/notes.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('/api/revision-notes');
  });

  test('GET /js/note.js returns 200', async () => {
    const res = await request(app).get('/js/note.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('getSlugFromPath');
    expect(res.text).toContain('renderNote');
  });
});

describe('Clear local data', () => {
  test('GET /js/clear-data.js returns 200', async () => {
    const res = await request(app).get('/js/clear-data.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.clearData');
    expect(res.text).toContain('confirmAndClear');
    expect(res.text).toContain('deleteDatabase');
  });

  test('index.html has the clear local data button', async () => {
    const res = await request(app).get('/');
    expect(res.text).toContain('data-clear-local-data');
    expect(res.text).toContain('Clear local data');
  });

  test('all major pages load clear-data.js', async () => {
    const pages = [
      '/',
      '/subjects',
      '/subjects/cardiology',
      '/quiz',
      '/play',
      '/history',
      '/mistakes',
      '/assistant',
      '/flashcards',
      '/notes',
      '/notes/any',
    ];
    for (const page of pages) {
      const res = await request(app).get(page);
      expect(res.text).toContain('/js/clear-data.js');
    }
  });

  test('landing.css has clear data button styles', async () => {
    const res = await request(app).get('/css/landing.css');
    expect(res.text).toContain('.site-footer__clear');
    expect(res.text).toContain('.site-footer__meta');
  });
});

describe('Nav injection', () => {
  test('chrome.js injects Flashcards + Notes nav links', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain("href='/flashcards'");
    expect(res.text).toContain("href='/notes'");
    expect(res.text).toContain('Flashcards');
    expect(res.text).toContain('Notes');
  });
});

describe('IDB extensions', () => {
  test('idb.js has flashcard + note cache helpers', async () => {
    const res = await request(app).get('/js/idb.js');
    expect(res.text).toContain('getFlashcards');
    expect(res.text).toContain('getNotes');
    expect(res.text).toContain('getAllCachedFlashcards');
    expect(res.text).toContain('getAllCachedNotes');
  });
});

describe('Backend endpoints used by these pages', () => {
  test('GET /api/flashcards responds', async () => {
    const res = await request(app).get('/api/flashcards');
    expect([200, 400, 500]).toContain(res.status);
  });

  test('GET /api/revision-notes responds', async () => {
    const res = await request(app).get('/api/revision-notes');
    expect([200, 400, 500]).toContain(res.status);
  });
});

describe('Route ordering', () => {
  test('GET /notes and GET /api/revision-notes return different content types', async () => {
    const pageRes = await request(app).get('/notes');
    const apiRes = await request(app).get('/api/revision-notes');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });

  test('GET /flashcards and GET /api/flashcards return different content types', async () => {
    const pageRes = await request(app).get('/flashcards');
    const apiRes = await request(app).get('/api/flashcards');
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });
});
