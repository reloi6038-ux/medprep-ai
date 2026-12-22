/**
 * tests/assistant-page.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 22 — the AI revision assistant.
 *
 * Covers:
 *   - GET /assistant HTML page
 *   - Static assets (markdown.js, assistant.js, assistant.css)
 *   - CSP compliance (no inline scripts)
 *   - New backend endpoint POST /api/ai/ask (validation cases only — no
 *     actual Gemini call; the mocked generation tests are covered in
 *     aiGeneration.test.js)
 *   - chrome.js injects the Ask AI nav link
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const app = require('../app');

describe('Assistant page (markup)', () => {
  test('GET /assistant returns HTML 200', async () => {
    const res = await request(app).get('/assistant');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('page has all key elements', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).toContain('data-assistant-page');
    expect(res.text).toContain('data-chat-messages');
    expect(res.text).toContain('data-chat-empty');
    expect(res.text).toContain('data-composer');
    expect(res.text).toContain('data-question-input');
    expect(res.text).toContain('data-send');
    expect(res.text).toContain('data-clear-chat');
    expect(res.text).toContain('data-suggestions');
  });

  test('page has 5 suggested questions', async () => {
    const res = await request(app).get('/assistant');
    const matches = res.text.match(/data-suggestion/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(5);
  });

  test('page has no inline scripts (CSP compliance)', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('page links markdown.js, assistant.js, assistant.css, chrome.js', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).toContain('/js/markdown.js');
    expect(res.text).toContain('/js/assistant.js');
    expect(res.text).toContain('/css/assistant.css');
    expect(res.text).toContain('/js/chrome.js');
  });

  test('page includes educational disclaimer', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).toMatch(/Educational use only/i);
  });
});

describe('Assistant assets', () => {
  test('GET /js/markdown.js returns 200', async () => {
    const res = await request(app).get('/js/markdown.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.markdown');
    expect(res.text).toContain('escapeHtml');
    expect(res.text).toContain('applyInline');
  });

  test('GET /js/assistant.js returns 200', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('askQuestion');
    expect(res.text).toContain('/api/ai/ask');
    expect(res.text).toContain('renderAssistantMessage');
  });

  test('GET /css/assistant.css returns 200', async () => {
    const res = await request(app).get('/css/assistant.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.chat-bubble');
    expect(res.text).toContain('.chat-typing');
    expect(res.text).toContain('.chat-keypoints');
  });
});

describe('POST /api/ai/ask — validation', () => {
  test('rejects an empty body with 400', async () => {
    const res = await request(app).post('/api/ai/ask').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects a too-short question', async () => {
    const res = await request(app).post('/api/ai/ask').send({ question: 'hi' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects an unknown style value', async () => {
    const res = await request(app).post('/api/ai/ask').send({
      question: 'What is heart failure?',
      style: 'nonsense',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('accepts a valid question (will call Gemini — mocked)', async () => {
    const { generateJson } = require('../services/geminiClient');
    generateJson.mockResolvedValue({
      text: JSON.stringify({
        answer:
          '## Heart Failure\n\nHeart failure is a clinical syndrome characterised by symptoms and signs of congestion and/or reduced cardiac output. ' +
          'It is a final common pathway for many cardiac diseases.',
        keyPoints: [
          'Heart failure is a clinical syndrome, not a single disease',
          'Ischaemic heart disease is the leading cause in the elderly',
          'BNP is a useful diagnostic biomarker',
        ],
        relatedTopics: ['Atrial Fibrillation', 'Hypertension'],
      }),
      model: 'test-model',
      responseTimeMs: 50,
      tokens: { prompt: 100, completion: 200, total: 300 },
    });

    const res = await request(app).post('/api/ai/ask').send({
      question: 'What is the pathophysiology of heart failure?',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.answer).toContain('Heart Failure');
    expect(Array.isArray(res.body.data.keyPoints)).toBe(true);
    expect(res.body.data.keyPoints.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(res.body.data.relatedTopics)).toBe(true);
    expect(res.body.disclaimer).toMatch(/education/i);
  });
});

describe('Nav injection', () => {
  test('chrome.js injects Ask AI nav link', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('href="/assistant"');
    expect(res.text).toContain('Ask AI');
  });
});

describe('Route ordering', () => {
  test('GET /assistant and GET /api/ai/* return different content', async () => {
    const pageRes = await request(app).get('/assistant');
    const apiRes = await request(app).post('/api/ai/ask').send({ question: 'too short' });
    expect(pageRes.headers['content-type']).toMatch(/text\/html/);
    expect(apiRes.headers['content-type']).toMatch(/application\/json/);
  });
});
