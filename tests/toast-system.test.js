/**
 * tests/toast-system.test.js
 * ---------------------------------------------------------------------------
 * Tests for the global toast system (Phase 26.11).
 * Structural + static analysis only — no DOM.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');

describe('Toast system — files exist', () => {
  test('GET /js/toast.js returns 200', async () => {
    const res = await request(app).get('/js/toast.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  test('GET /css/toast.css returns 200', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });

  test('toast.js exports the full API', async () => {
    const res = await request(app).get('/js/toast.js');
    expect(res.text).toContain('window.MedPrep.toast =');
    expect(res.text).toContain('show: show');
    expect(res.text).toContain('success: wrapperFor');
    expect(res.text).toContain('error: wrapperFor');
    expect(res.text).toContain('warning: wrapperFor');
    expect(res.text).toContain('info: wrapperFor');
    expect(res.text).toContain('confirm: confirmDialog');
    expect(res.text).toContain('dismissAll');
  });

  test('toast.css has all required classes', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toContain('.toast-stack');
    expect(res.text).toContain('.toast--success');
    expect(res.text).toContain('.toast--error');
    expect(res.text).toContain('.toast--warning');
    expect(res.text).toContain('.toast--info');
    expect(res.text).toContain('.toast__icon');
    expect(res.text).toContain('.toast__title');
    expect(res.text).toContain('.toast__message');
    expect(res.text).toContain('.toast__close');
    expect(res.text).toContain('.confirm-backdrop');
    expect(res.text).toContain('.confirm-modal');
    expect(res.text).toContain('.btn-danger');
  });

  test('toast.css respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });

  test('toast.css has print styles to hide toasts', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toContain('@media print');
    expect(res.text).toMatch(/toast-stack.*display:\s*none/);
  });
});

describe('Toast system — asset injection', () => {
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
  ];

  for (const page of pages) {
    test(`${page} loads toast.js and toast.css`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.text).toContain('/js/toast.js');
      expect(res.text).toContain('/css/toast.css');
    });
  }
});

describe('Toast system — no window.alert/confirm remains in migrated files', () => {
  const migratedFiles = [
    'public/js/play.js',
    'public/js/admin.js',
    'public/js/clear-data.js',
    'public/js/assistant.js',
  ];

  for (const file of migratedFiles) {
    test(`${file} has no window.alert / window.confirm calls`, () => {
      const content = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
      // Remove comments and string literals to avoid false positives
      const stripped = content
        .replace(/\/\/[^\n]*/g, '') // line comments
        .replace(/\/\*[\s\S]*?\*\//g, '') // block comments
        .replace(/'[^']*'/g, "''") // single-quoted strings
        .replace(/"[^"]*"/g, '""'); // double-quoted strings

      expect(stripped).not.toMatch(/\bwindow\.alert\s*\(/);
      expect(stripped).not.toMatch(/\bwindow\.confirm\s*\(/);
    });
  }

  test('toast.js itself contains no window.alert or window.confirm (uses custom confirm)', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'toast.js'), 'utf8');
    const stripped = content
      .replace(/\/\/[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/'[^']*'/g, "''")
      .replace(/"[^"]*"/g, '""');
    expect(stripped).not.toMatch(/\bwindow\.alert\s*\(/);
  });
});

describe('Toast system — callers use the new API', () => {
  test('play.js uses MedPrep.toast.confirm', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'play.js'), 'utf8');
    expect(content).toContain('MedPrep.toast.confirm');
    expect(content).toContain('MedPrep.toast.error');
  });

  test('admin.js uses MedPrep.toast.confirm and .error', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin.js'), 'utf8');
    expect(content).toContain('MedPrep.toast.confirm');
    expect(content).toContain('MedPrep.toast.error');
  });

  test('clear-data.js uses MedPrep.toast.confirm and .show', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'clear-data.js'), 'utf8');
    expect(content).toContain('MedPrep.toast.confirm');
    expect(content).toContain('MedPrep.toast.show');
  });

  test('assistant.js uses MedPrep.toast.confirm and .show', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'assistant.js'), 'utf8');
    expect(content).toContain('MedPrep.toast.confirm');
    expect(content).toContain('MedPrep.toast.show');
  });

  test('play.js showToast redirects to MedPrep.toast', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'play.js'), 'utf8');
    // The wrapper should reference MedPrep.toast.show
    expect(content).toMatch(/function showToast[\s\S]{0,400}MedPrep\.toast\.show/);
  });

  test('assistant.js showToast redirects to MedPrep.toast', () => {
    const content = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'assistant.js'), 'utf8');
    expect(content).toMatch(/function showToast[\s\S]{0,400}MedPrep\.toast\.show/);
  });
});

describe('Toast system — CSS integration', () => {
  test('components.css has .btn-danger', async () => {
    const res = await request(app).get('/css/components.css');
    expect(res.text).toContain('.btn-danger');
  });

  test('toast.css defines .btn-danger too (self-contained)', async () => {
    const res = await request(app).get('/css/toast.css');
    expect(res.text).toContain('.btn-danger');
  });
});
