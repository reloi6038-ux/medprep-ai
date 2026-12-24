/**
 * tests/assistant-enhancements.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 26.10 — AI Assistant enhancements:
 *   - /api/ai/ask accepts bypassCache
 *   - /api/ai/quiz-me endpoint
 *   - IDB customFlashcards store
 *   - Frontend toolbar + quiz markup
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const app = require('../app');

describe('AI Assistant enhancements — backend endpoints', () => {
  test('POST /api/ai/ask accepts bypassCache: true', async () => {
    const { generateJson } = require('../services/geminiClient');
    generateJson.mockResolvedValue({
      text: JSON.stringify({
        answer:
          'Test answer with more than one hundred characters to satisfy the validation minimum of 100 chars for the response. ' +
          'This answer provides educational content about the topic in question.',
        keyPoints: ['Point one', 'Point two', 'Point three'],
        relatedTopics: ['Topic A', 'Topic B'],
      }),
      model: 'test-model',
      responseTimeMs: 40,
      tokens: { prompt: 50, completion: 100, total: 150 },
    });

    const res = await request(app).post('/api/ai/ask').send({
      question: 'What is heart failure?',
      bypassCache: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.answer).toBeTruthy();
    expect(generateJson).toHaveBeenCalledTimes(1);
  });

  test('POST /api/ai/quiz-me generates MCQs', async () => {
    const { generateJson } = require('../services/geminiClient');
    generateJson.mockResolvedValue({
      text: JSON.stringify([
        {
          stem: 'What is the most common cause of heart failure in the elderly?',
          options: [
            { label: 'A', text: 'Ischaemic heart disease' },
            { label: 'B', text: 'Valvular disease' },
            { label: 'C', text: 'Hypertension' },
            { label: 'D', text: 'Cardiomyopathy' },
          ],
          correctOption: 'A',
          explanation:
            'Ischaemic heart disease is the leading cause of heart failure in the elderly. Valvular disease, hypertension, and cardiomyopathy are less common causes.',
          difficulty: 'intermediate',
        },
      ]),
      model: 'test-model',
      responseTimeMs: 50,
      tokens: { prompt: 80, completion: 120, total: 200 },
    });

    const res = await request(app).post('/api/ai/quiz-me').send({
      question: 'What is the pathophysiology of heart failure?',
      count: 3,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.questions)).toBe(true);
    expect(res.body.data.questions.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.questions[0].stem).toBeTruthy();
    expect(res.body.data.questions[0].options.length).toBe(4);
    expect(res.body.data.questions[0].correctOption).toBe('A');
    expect(res.body.data.questions[0].explanation).toBeTruthy();
  });

  test('POST /api/ai/quiz-me validates question length', async () => {
    const res = await request(app).post('/api/ai/quiz-me').send({
      question: 'hi',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('POST /api/ai/quiz-me rejects empty body', async () => {
    const res = await request(app).post('/api/ai/quiz-me').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('POST /api/ai/quiz-me has disclaimer in response', async () => {
    const { generateJson } = require('../services/geminiClient');
    generateJson.mockResolvedValue({
      text: JSON.stringify([
        {
          stem: 'What is the capital of medicine?',
          options: [
            { label: 'A', text: 'A' },
            { label: 'B', text: 'B' },
            { label: 'C', text: 'C' },
            { label: 'D', text: 'D' },
          ],
          correctOption: 'A',
          explanation: 'Explanation must be at least 20 characters long to pass validation.',
          difficulty: 'intermediate',
        },
      ]),
      model: 'test-model',
      responseTimeMs: 40,
      tokens: { prompt: 50, completion: 100, total: 150 },
    });

    const res = await request(app).post('/api/ai/quiz-me').send({
      question: 'What is the mechanism of heart failure?',
    });

    expect(res.status).toBe(201);
    expect(res.body.disclaimer).toMatch(/education/i);
  });
});

describe('AI Assistant enhancements — frontend markup', () => {
  test('assistant page has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/assistant');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('assistant.js has the new action handlers', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.text).toContain('handleRegenerate');
    expect(res.text).toContain('handleSaveFlashcard');
    expect(res.text).toContain('handleQuizMe');
    expect(res.text).toContain('handleQuizOption');
  });

  test('assistant.js has the toolbar markup builders', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.text).toContain('assistant-toolbar');
    expect(res.text).toContain('data-msg-action="regenerate"');
    expect(res.text).toContain('data-msg-action="save-flashcard"');
    expect(res.text).toContain('data-msg-action="quiz-me"');
  });

  test('assistant.js has inline quiz rendering', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.text).toContain('renderInlineQuiz');
    expect(res.text).toContain('inline-quiz__option');
    expect(res.text).toContain('/api/ai/quiz-me');
  });

  test('assistant.js stores userQuestion on assistant messages', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.text).toContain('userQuestion: q');
  });
});

describe('AI Assistant enhancements — CSS', () => {
  test('assistant.css has toolbar styles', async () => {
    const res = await request(app).get('/css/assistant.css');
    expect(res.text).toContain('.assistant-toolbar');
    expect(res.text).toContain('.assistant-toolbar__btn');
    expect(res.text).toContain('.assistant-toast');
  });

  test('assistant.css has inline quiz styles', async () => {
    const res = await request(app).get('/css/assistant.css');
    expect(res.text).toContain('.inline-quiz');
    expect(res.text).toContain('.inline-quiz__option');
    expect(res.text).toContain('.inline-quiz__feedback--correct');
    expect(res.text).toContain('.inline-quiz__feedback--wrong');
  });
});

describe('AI Assistant enhancements — IDB', () => {
  test('idb.js has DB_VERSION = 3', async () => {
    const res = await request(app).get('/js/idb.js');
    expect(res.text).toContain('DB_VERSION = 3');
  });

  test('idb.js has customFlashcards store + helpers', async () => {
    const res = await request(app).get('/js/idb.js');
    expect(res.text).toContain('customFlashcards');
    expect(res.text).toContain('saveCustomFlashcard');
    expect(res.text).toContain('listCustomFlashcards');
    expect(res.text).toContain('deleteCustomFlashcard');
  });

  test('idb.js exports the customFlashcards helpers', async () => {
    const res = await request(app).get('/js/idb.js');
    expect(res.text).toContain('saveCustomFlashcard: saveCustomFlashcard');
    expect(res.text).toContain('listCustomFlashcards: listCustomFlashcards');
  });
});

describe('AI Assistant enhancements — flashcards integration', () => {
  test('flashcards.js has loadCustomCards function', async () => {
    const res = await request(app).get('/js/flashcards.js');
    expect(res.text).toContain('function loadCustomCards');
  });

  test('flashcards.js calls listCustomFlashcards', async () => {
    const res = await request(app).get('/js/flashcards.js');
    expect(res.text).toContain('listCustomFlashcards');
  });

  test('flashcards.js merges custom cards into state.allCards', async () => {
    const res = await request(app).get('/js/flashcards.js');
    expect(res.text).toMatch(/cards\s*=\s*cards\.concat\(customCards\)/);
  });
});

describe('AI Assistant enhancements — services', () => {
  test('aiQuizMeService exists', () => {
    const service = require('../services/aiQuizMeService');
    expect(typeof service.quizMe).toBe('function');
  });

  test('promptBuilder exports quiz-me prompt', () => {
    const pb = require('../services/promptBuilder');
    expect(pb.SYSTEM_INSTRUCTION_QUIZ_ME).toBeTruthy();
    expect(typeof pb.buildQuizMePrompt).toBe('function');
  });

  test('aiAssistantService supports bypassCache', async () => {
    const { generateJson } = require('../services/geminiClient');
    generateJson.mockResolvedValue({
      text: JSON.stringify({
        answer:
          'Test answer with more than one hundred characters to satisfy the validation minimum of 100 chars for the response. ' +
          'This is a fresh regeneration that should not be cached.',
        keyPoints: ['Point one', 'Point two', 'Point three'],
        relatedTopics: ['Topic A', 'Topic B'],
      }),
      model: 'test-model',
      responseTimeMs: 40,
      tokens: { prompt: 50, completion: 100, total: 150 },
    });

    const res = await request(app).post('/api/ai/ask').send({
      question: 'What is hypertension?',
      bypassCache: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.meta.cached).toBe(false);
  });
});
