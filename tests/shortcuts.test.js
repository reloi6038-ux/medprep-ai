/**
 * tests/shortcuts.test.js
 * ---------------------------------------------------------------------------
 * Tests for the keyboard shortcut help modal (Phase 26.16).
 * Static checks — no browser execution.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');

describe('Shortcuts — assets exist', () => {
  test('GET /js/shortcuts.js returns 200', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('GET /css/shortcuts.css returns 200', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });

  test('shortcuts.js exposes the API', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain('MedPrep.shortcuts');
    expect(res.text).toContain('register: register');
    expect(res.text).toContain('clearScope: clearScope');
    expect(res.text).toContain('showHelp: showHelp');
    expect(res.text).toContain('hideHelp: hideHelp');
    expect(res.text).toContain('prettyKey: prettyKey');
  });

  test('shortcuts.js opens modal on ? key', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain("key === '?'");
    expect(res.text).toContain('showHelp()');
  });

  test('shortcuts.js has a typing guard (does not fire in input fields)', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain('isTypingTarget');
    expect(res.text).toContain("tag === 'INPUT'");
    expect(res.text).toContain("tag === 'TEXTAREA'");
  });

  test('shortcuts.js has a focus trap in the modal', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain('trapFocus');
    expect(res.text).toContain("event.key === 'Tab'");
    expect(res.text).toContain("event.key === 'Escape'");
  });

  test('shortcuts.js groups by scope', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain('groupRegistry');
    expect(res.text).toContain('scope');
  });

  test('shortcuts.js modal is accessible (role=dialog)', async () => {
    const res = await request(app).get('/js/shortcuts.js');
    expect(res.text).toContain("setAttribute('role', 'dialog')");
    expect(res.text).toContain("setAttribute('aria-modal', 'true')");
    expect(res.text).toContain('aria-labelledby');
  });
});

describe('Shortcuts — CSS', () => {
  test('shortcuts.css has modal styles', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.text).toContain('.shortcuts-backdrop');
    expect(res.text).toContain('.shortcuts-modal');
    expect(res.text).toContain('.shortcuts-modal__header');
    expect(res.text).toContain('.shortcuts-modal__body');
    expect(res.text).toContain('.shortcuts-modal__footer');
    expect(res.text).toContain('.shortcuts-group');
    expect(res.text).toContain('.shortcuts-item');
    expect(res.text).toContain('.shortcut-key');
  });

  test('shortcuts.css has reduced-motion support', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });

  test('shortcuts.css has dark mode support', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.text).toContain("[data-theme='dark'] .shortcuts-modal");
  });

  test('shortcuts.css is mobile responsive', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.text).toMatch(/@media \(max-width: 640px\)[\s\S]*\.shortcuts-modal/);
  });

  test('shortcuts.css is hidden in print', async () => {
    const res = await request(app).get('/css/shortcuts.css');
    expect(res.text).toMatch(/@media print[\s\S]*shortcuts-backdrop[\s\S]*display:\s*none/);
  });
});

describe('Shortcuts — HTML injection', () => {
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
    test(`${page} loads shortcuts.js and shortcuts.css`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/shortcuts.js');
      expect(res.text).toContain('shortcuts.css');
    });
  }
});

describe('Shortcuts — page registrations', () => {
  test('chrome.js registers global shortcuts (Shift+D, ?, Alt+H)', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'chrome.js'),
      'utf8'
    );
    expect(src).toContain('MedPrep.shortcuts.register');
    expect(src).toContain("scope: 'General'");
    expect(src).toContain('Shift+D');
    expect(src).toContain('Alt+H');
  });

  test('play.js registers quiz shortcuts (arrows, 1-4, F)', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'play.js'),
      'utf8'
    );
    expect(src).toContain("scope: 'Quiz'");
    expect(src).toContain('ArrowLeft');
    expect(src).toContain('ArrowRight');
    expect(src).toContain('Select option');
    expect(src).toContain('Flag for review');
  });

  test('flashcards.js registers flashcard shortcuts (Space, arrows, 1-4)', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'flashcards.js'),
      'utf8'
    );
    expect(src).toContain("scope: 'Flashcards'");
    expect(src).toContain('Flip card');
    expect(src).toContain('Rate: Again');
    expect(src).toContain('Rate: Hard');
    expect(src).toContain('Rate: Good');
    expect(src).toContain('Rate: Easy');
  });

  test('assistant.js registers assistant shortcuts', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'assistant.js'),
      'utf8'
    );
    expect(src).toContain("scope: 'Assistant'");
    expect(src).toContain('Close quiz');
  });

  test('subjects.js registers subject search shortcut', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'subjects.js'),
      'utf8'
    );
    expect(src).toContain("scope: 'Subjects'");
    expect(src).toContain('Focus search');
  });
});

describe('Shortcuts — service worker', () => {
  test('service worker caches shortcuts assets', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/css/shortcuts.css'");
    expect(res.text).toContain("'/js/shortcuts.js'");
  });

  test('service worker CACHE_VERSION is v6', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('medprep-v6');
  });
});
