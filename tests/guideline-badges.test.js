/**
 * tests/guideline-badges.test.js
 * ---------------------------------------------------------------------------
 * Tests for the guideline badges feature (Phase 26.14).
 * Covers: model field, validator, AI generation flow, scoring output,
 * markup rendering, CSS styles.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const env = require('../config/env');
const { validateQuestion } = require('../services/questionValidator');
const { calculateScore } = require('../services/scoringService');
const Question = require('../models/Question');

const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

// ---------- Model ----------

describe('Guideline badge — Question model', () => {
  test('Question schema has a guideline field', () => {
    const path = Question.schema.path('guideline');
    expect(path).toBeDefined();
  });

  test('guideline field has default empty string', () => {
    const path = Question.schema.path('guideline');
    expect(path.options.default).toBe('');
  });

  test('guideline field enforces maxlength 80', () => {
    const path = Question.schema.path('guideline');
    expect(path.options.maxlength).toBe(80);
  });

  test('guideline field is indexed', () => {
    const path = Question.schema.path('guideline');
    expect(path.options.index).toBe(true);
  });
});

// ---------- Validator ----------

describe('Guideline badge — validator', () => {
  const baseQuestion = () => ({
    stem: 'A 68-year-old man presents with orthopnoea and bilateral basal crepitations.',
    options: [
      { label: 'A', text: 'Heart failure' },
      { label: 'B', text: 'Pneumonia' },
      { label: 'C', text: 'Pulmonary embolism' },
      { label: 'D', text: 'COPD exacerbation' },
    ],
    correctOption: 'A',
    explanation:
      'Orthopnoea and basal crepitations indicate pulmonary congestion from heart failure. Pneumonia presents with fever; PE with sudden dyspnoea; COPD with wheeze.',
    difficulty: 'intermediate',
    tags: ['heart failure'],
  });

  test('accepts a question with a valid guideline', () => {
    const raw = { ...baseQuestion(), guideline: 'NICE 2024' };
    const result = validateQuestion(raw, { difficulty: 'intermediate' });
    expect(result.valid).toBe(true);
    expect(result.normalized.guideline).toBe('NICE 2024');
  });

  test('accepts a question without a guideline', () => {
    const result = validateQuestion(baseQuestion(), { difficulty: 'intermediate' });
    expect(result.valid).toBe(true);
    expect(result.normalized.guideline).toBeUndefined();
  });

  test('rejects a guideline longer than 80 characters', () => {
    const raw = { ...baseQuestion(), guideline: 'A'.repeat(81) };
    const result = validateQuestion(raw, { difficulty: 'intermediate' });
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/guideline must be at most 80/);
  });

  test('trims whitespace from the guideline', () => {
    const raw = { ...baseQuestion(), guideline: '   ESC 2023   ' };
    const result = validateQuestion(raw, { difficulty: 'intermediate' });
    expect(result.valid).toBe(true);
    expect(result.normalized.guideline).toBe('ESC 2023');
  });

  test('treats empty guideline string as no guideline', () => {
    const raw = { ...baseQuestion(), guideline: '   ' };
    const result = validateQuestion(raw, { difficulty: 'intermediate' });
    expect(result.valid).toBe(true);
    expect(result.normalized.guideline).toBeUndefined();
  });

  test('rejects non-string guideline gracefully (no crash)', () => {
    const raw = { ...baseQuestion(), guideline: 12345 };
    // The validator should either coerce to string or reject — either way no crash
    const result = validateQuestion(raw, { difficulty: 'intermediate' });
    // Number 12345 becomes "12345" via cleanString → length 5 → valid
    expect(result.valid).toBe(true);
    expect(result.normalized.guideline).toBe('12345');
  });
});

// ---------- Scoring ----------

describe('Guideline badge — scoring service', () => {
  test('calculateScore includes guideline in questionResults', () => {
    const qId = new mongoose.Types.ObjectId();
    const q = {
      _id: qId,
      stem: 'Test question',
      options: [{ label: 'A', text: 'A' }],
      correctOption: 'A',
      explanation: 'Test explanation',
      subject: null,
      topic: null,
      guideline: 'NICE 2024',
    };
    const session = {
      questions: [{ question: qId, order: 0 }],
      answers: [{ question: qId, selected: 'A', flagged: false }],
      startedAt: new Date(Date.now() - 60000),
      submittedAt: new Date(),
    };
    const questionsById = new Map([[String(qId), q]]);
    const result = calculateScore({ session, questionsById });
    expect(result.questionResults[0].guideline).toBe('NICE 2024');
  });

  test('calculateScore defaults guideline to empty string when missing', () => {
    const qId = new mongoose.Types.ObjectId();
    const q = {
      _id: qId,
      stem: 'Test question',
      options: [{ label: 'A', text: 'A' }],
      correctOption: 'A',
      explanation: 'Test explanation',
      subject: null,
      topic: null,
    };
    const session = {
      questions: [{ question: qId, order: 0 }],
      answers: [{ question: qId, selected: 'A', flagged: false }],
      startedAt: new Date(Date.now() - 60000),
      submittedAt: new Date(),
    };
    const questionsById = new Map([[String(qId), q]]);
    const result = calculateScore({ session, questionsById });
    expect(result.questionResults[0].guideline).toBe('');
  });
});

// ---------- AI generation flow (mocked) ----------

const describeIfDb = hasDb ? describe : describe.skip;

describeIfDb('Guideline badge — AI generation (mocked Gemini)', () => {
  test('AI-generated question with guideline is saved with the field set', async () => {
    const { connectDatabase, disconnectDatabase } = require('../config/db');
    const { generateJson } = require('../services/geminiClient');

    await connectDatabase();

    generateJson.mockResolvedValueOnce({
      text: JSON.stringify([
        {
          stem:
            'AI GUIDELINE TEST: A 68-year-old man presents with orthopnoea and bilateral basal crepitations. What is the most likely diagnosis?',
          options: [
            { label: 'A', text: 'Heart failure' },
            { label: 'B', text: 'Pneumonia' },
            { label: 'C', text: 'Pulmonary embolism' },
            { label: 'D', text: 'COPD exacerbation' },
          ],
          correctOption: 'A',
          explanation:
            'Orthopnoea and basal crepitations indicate pulmonary congestion from heart failure. Pneumonia presents with fever; PE with sudden dyspnoea; COPD with wheeze.',
          difficulty: 'intermediate',
          guideline: 'NICE 2024',
          tags: ['heart failure'],
        },
      ]),
      model: 'test-model',
      responseTimeMs: 40,
      tokens: { prompt: 50, completion: 100, total: 150 },
    });

    const res = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      difficulty: 'intermediate',
      questionType: 'mcq',
      count: 1,
      includeAnswers: true,
      bypassCache: true,
      fallbackToBank: false,
    });

    expect(res.status).toBe(201);
    expect(res.body.meta.generated).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].guideline).toBe('NICE 2024');

    // Verify it's persisted
    const saved = await Question.findById(res.body.data[0]._id).lean();
    expect(saved.guideline).toBe('NICE 2024');

    // Cleanup
    await Question.deleteOne({ _id: res.body.data[0]._id });
    await disconnectDatabase();
  }, 30000);
});

// ---------- Frontend wiring ----------

describe('Guideline badge — frontend markup', () => {
  test('components.css has guideline-badge styles', async () => {
    const res = await request(app).get('/css/components.css');
    expect(res.text).toContain('.guideline-badge');
    expect(res.text).toContain('[data-theme=\'dark\'] .guideline-badge');
  });

  test('play.html has question-card__meta container', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('data-question-meta');
    expect(res.text).toContain('question-card__meta');
  });

  test('quiz.css has question-card__meta styles', async () => {
    const res = await request(app).get('/css/quiz.css');
    expect(res.text).toContain('.question-card__meta');
  });

  test('play.js renders guideline badge in renderQuestion', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('data-question-meta');
    expect(res.text).toContain('guideline-badge');
    expect(res.text).toContain('q.guideline');
  });

  test('results.js renders guideline badge on review cards', async () => {
    const res = await request(app).get('/js/results.js');
    expect(res.text).toContain('guidelineBadge');
    expect(res.text).toContain('q.guideline');
  });

  test('mistakes.js renders guideline badge on mistake cards', async () => {
    const res = await request(app).get('/js/mistakes.js');
    expect(res.text).toContain('guidelineBadge');
    expect(res.text).toContain('item.guideline');
  });
});

// ---------- Backend wiring ----------

describe('Guideline badge — backend wiring', () => {
  test('aiQuestionService saves guideline', async () => {
    const res = await request(app).get('/js/play.js'); // sanity — server is up
    expect(res.status).toBe(200);
    // Source check via fs
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'services', 'aiQuestionService.js'),
      'utf8'
    );
    expect(src).toContain('guideline: candidate.guideline');
  });

  test('scoringService includes guideline in questionResults', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'services', 'scoringService.js'),
      'utf8'
    );
    expect(src).toContain('guideline: q.guideline || \'\'');
  });

  test('examService includes guideline in toAnswerSafe', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'services', 'examService.js'),
      'utf8'
    );
    expect(src).toContain('guideline: q.guideline || \'\'');
  });

  test('questionRoutes Joi schema allows guideline', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'routes', 'questionRoutes.js'),
      'utf8'
    );
    expect(src).toContain('guideline: Joi.string()');
  });

  test('promptBuilder has guideline in schema + instructions', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '..', 'services', 'promptBuilder.js'),
      'utf8'
    );
    // Schema
    expect(src).toMatch(/guideline: \{\s*type: Type\.STRING/);
    // Both system instructions mention guideline
    const matches = src.match(/include a [`"]guideline[`"] field/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });
});
