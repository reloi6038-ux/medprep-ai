/**
 * tests/quiz-premium.test.js
 * ---------------------------------------------------------------------------
 * Structural checks for the premium quiz setup page.
 * All original data-* hooks must still be present.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');

describe('Premium quiz page — new structure', () => {
  test('quiz page has the two-column setup layout', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-setup__form');
    expect(res.text).toContain('quiz-setup__summary');
  });

  test('quiz page has mode cards with icons', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-mode-grid');
    expect(res.text).toContain('quiz-mode-card');
    expect(res.text).toContain('quiz-mode-card__icon');
    expect(res.text).toContain('quiz-mode-card__title');
  });

  test('quiz page has difficulty cards', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-difficulty-grid');
    expect(res.text).toContain('quiz-difficulty-card');
  });

  test('quiz page has source cards', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-source-grid');
    expect(res.text).toContain('quiz-source-card');
  });

  test('quiz page has count stepper buttons', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('data-count-dec');
    expect(res.text).toContain('data-count-inc');
    expect(res.text).toContain('quiz-count-btn');
  });

  test('quiz page has duration stepper buttons', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('data-duration-dec');
    expect(res.text).toContain('data-duration-inc');
  });

  test('quiz page has live summary preview', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-summary-card');
    expect(res.text).toContain('data-summary-subject');
    expect(res.text).toContain('data-summary-mode');
    expect(res.text).toContain('data-summary-count');
    expect(res.text).toContain('data-summary-duration');
    expect(res.text).toContain('data-summary-source');
    expect(res.text).toContain('data-summary-estimate');
  });
});

describe('Premium quiz page — preserved hooks', () => {
  test('all original form field names preserved', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('name="mode"');
    expect(res.text).toContain('name="difficulty"');
    expect(res.text).toContain('name="count"');
    expect(res.text).toContain('name="durationMinutes"');
    expect(res.text).toContain('name="source"');
  });

  test('mode and source values preserved', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('value="practice"');
    expect(res.text).toContain('value="exam"');
    expect(res.text).toContain('value="bank"');
    expect(res.text).toContain('value="ai"');
  });

  test('duration group still hidden initially', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toMatch(/data-exam-duration-group[^>]*hidden/);
  });

  test('all data-* hooks for JS preserved', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('data-quiz-form');
    expect(res.text).toContain('data-quiz-context');
    expect(res.text).toContain('data-form-error');
    expect(res.text).toContain('data-submit');
    expect(res.text).toContain('data-breadcrumb-subject');
  });

  test('no inline scripts (CSP)', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('all script tags present', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('/js/theme-bootstrap.js');
    expect(res.text).toContain('/js/storage.js');
    expect(res.text).toContain('/js/api.js');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('/js/quiz.js');
    expect(res.text).toContain('/js/idb.js');
    expect(res.text).toContain('/js/offline.js');
    expect(res.text).toContain('/js/bundle.js');
  });

  test('quiz.js has new summary + stepper functions', async () => {
    const res = await request(app).get('/js/quiz.js');
    expect(res.text).toContain('function updateSummary');
    expect(res.text).toContain('function wireStepperButtons');
    expect(res.text).toContain('btn-loading');
  });

  test('quiz.js has offline AI guard', async () => {
    const res = await request(app).get('/js/quiz.js');
    expect(res.text).toContain('AI-generated questions require');
  });
});

describe('Premium quiz page — new CSS classes', () => {
  test('quiz.css has all new premium classes', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.quiz-setup__form');
    expect(res.text).toContain('.quiz-mode-card');
    expect(res.text).toContain('.quiz-difficulty-card');
    expect(res.text).toContain('.quiz-source-card');
    expect(res.text).toContain('.quiz-count-input');
    expect(res.text).toContain('.quiz-summary-card');
    expect(res.text).toContain('.btn-loading');
  });
});

describe('Premium quiz page — old classes still present', () => {
  test('form-error and is-hidden are still styled', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.form-error');
    expect(res.text).toContain('.is-hidden');
  });

  test('play page styles still present', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.play-header');
    expect(res.text).toContain('.question-card');
    expect(res.text).toContain('.nav-panel');
  });
});

describe('Premium quiz page — presets (Phase 25.5)', () => {
  test('quiz page has preset buttons', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-presets');
    expect(res.text).toContain('data-preset="quick"');
    expect(res.text).toContain('data-preset="standard"');
    expect(res.text).toContain('data-preset="exam"');
  });

  test('standard preset is marked recommended', async () => {
    const res = await request(app).get('/quiz');
    expect(res.text).toContain('quiz-preset--recommended');
    expect(res.text).toContain('Recommended');
  });

  test('quiz.js has wirePresets function', async () => {
    const res = await request(app).get('/js/quiz.js');
    expect(res.text).toContain('function wirePresets');
    expect(res.text).toContain('data-preset');
  });

  test('quiz.css has preset styles', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.quiz-presets');
    expect(res.text).toContain('.quiz-preset');
    expect(res.text).toContain('.quiz-preset--recommended');
  });
});
