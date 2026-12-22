/**
 * tests/aiGeneration.test.js
 * ---------------------------------------------------------------------------
 * Integration tests for POST /api/ai/questions/generate.
 * Gemini is mocked. Suite skips when MONGODB_URI is a placeholder.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { generateJson } = require('../services/geminiClient');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const AIGeneration = require('../models/AIGeneration');
const cache = require('../services/generationCache');
const ApiError = require('../utils/ApiError');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

const testStartedAt = new Date();
let subject = null;

function makeQuestion(overrides = {}) {
  return {
    stem: 'AI TEST: A 68-year-old man presents with orthopnoea and bilateral basal crepitations. What is the most likely diagnosis?',
    options: [
      { label: 'A', text: 'Heart failure' },
      { label: 'B', text: 'Community-acquired pneumonia' },
      { label: 'C', text: 'Pulmonary embolism' },
      { label: 'D', text: 'COPD exacerbation' },
    ],
    correctOption: 'A',
    explanation:
      'Orthopnoea and basal crepitations indicate pulmonary congestion from heart failure. Pneumonia usually presents with fever and focal consolidation; PE with sudden dyspnoea and pleuritic pain; COPD with wheeze and smoking history.',
    difficulty: 'intermediate',
    questionType: 'mcq',
    tags: ['heart failure'],
    ...overrides,
  };
}

function mockGemini(payload) {
  return {
    text: typeof payload === 'string' ? payload : JSON.stringify(payload),
    model: 'test-model',
    responseTimeMs: 50,
    tokens: { prompt: 100, completion: 200, total: 300 },
  };
}

beforeAll(async () => {
  await connectDatabase();
  await Question.deleteMany({ stem: /^AI TEST/ });

  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
}, 60000);

afterAll(async () => {
  await Question.deleteMany({ stem: /^AI TEST/ });
  await AIGeneration.deleteMany({ createdAt: { $gte: testStartedAt } });
  await disconnectDatabase();
}, 30000);

beforeEach(async () => {
  generateJson.mockReset();
  cache.clear();
  // Clean AI TEST questions so each test starts from an empty bank.
  // Without this, the "detects duplicates" test inherits the question created
  // by the "happy path" test, so its first call is already a duplicate.
  await Question.deleteMany({ stem: /^AI TEST/ });
});

describeIfDb('POST /api/ai/questions/generate (Phase 9)', () => {
  test('happy path: generates, validates, saves and audits', async () => {
    generateJson.mockResolvedValue(mockGemini([makeQuestion()]));

    const res = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      difficulty: 'intermediate',
      questionType: 'mcq',
      count: 1,
      includeAnswers: true,
      bypassCache: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.meta.generated).toBeGreaterThanOrEqual(1);
    expect(res.body.meta.fallback).toBe(false);
    expect(res.body.data[0].correctOption).toBe('A');
    expect(res.body.disclaimer).toMatch(/education/i);

    const saved = await Question.findById(res.body.data[0]._id).lean();
    expect(saved).toBeDefined();
    expect(saved.source).toBe('ai');
    expect(saved.verified).toBe(false);

    const audit = await AIGeneration.findOne({ status: 'success' }).sort({ createdAt: -1 }).lean();
    expect(audit).toBeDefined();
    expect(audit.tokensUsed.total).toBe(300);
  });

  test('returns 502 AI_INVALID_RESPONSE when Gemini returns garbage', async () => {
    generateJson.mockResolvedValue(mockGemini('this is definitely not json'));

    const res = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      count: 1,
      bypassCache: true,
      fallbackToBank: false,
    });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_INVALID_RESPONSE');
  });

  test('returns 502 AI_NO_VALID_QUESTIONS when every question fails validation', async () => {
    const bad = makeQuestion({ options: makeQuestion().options.slice(0, 3) });
    generateJson.mockResolvedValue(mockGemini([bad]));

    const res = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      count: 1,
      bypassCache: true,
      fallbackToBank: false,
    });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_NO_VALID_QUESTIONS');
  });

  test('detects duplicates on a second identical generation', async () => {
    const payload = [makeQuestion()];

    generateJson.mockResolvedValue(mockGemini(payload));
    const first = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      count: 1,
      includeAnswers: true,
      bypassCache: true,
    });
    expect(first.status).toBe(201);
    expect(first.body.meta.generated).toBeGreaterThanOrEqual(1);

    generateJson.mockResolvedValue(mockGemini(payload));
    const second = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'heart-failure',
      count: 1,
      includeAnswers: true,
      bypassCache: true,
    });

    expect(second.status).toBe(201);
    expect(second.body.meta.duplicates).toBeGreaterThanOrEqual(1);
    expect(second.body.meta.generated).toBe(0);
  });

  test('falls back to bank questions when Gemini is unavailable', async () => {
    const arrhythmiasTopic = await Topic.findOne({
      slug: 'arrhythmias',
      subject: subject._id,
    }).lean();

    const bankQuestion = await Question.create({
      stem: 'AI TEST bank fallback: Which drug is first-line for rate control in atrial fibrillation?',
      options: [
        { label: 'A', text: 'Atenolol' },
        { label: 'B', text: 'Adenosine' },
        { label: 'C', text: 'Digoxin' },
        { label: 'D', text: 'Amiodarone' },
      ],
      correctOption: 'A',
      explanation:
        'Beta-blockers such as atenolol are first-line for rate control in atrial fibrillation without haemodynamic compromise.',
      subject: subject._id,
      topic: arrhythmiasTopic ? arrhythmiasTopic._id : undefined,
      difficulty: 'intermediate',
      questionType: 'mcq',
      source: 'manual',
      verified: true,
    });

    expect(bankQuestion).toBeDefined();

    generateJson.mockRejectedValue(new ApiError(503, 'AI_UNAVAILABLE', 'Gemini is down'));

    const res = await request(app).post('/api/ai/questions/generate').send({
      subject: 'cardiology',
      topic: 'arrhythmias',
      difficulty: 'intermediate',
      questionType: 'mcq',
      count: 1,
      bypassCache: true,
      fallbackToBank: true,
    });

    expect(res.status).toBe(200);
    expect(res.body.meta.fallback).toBe(true);
    expect(res.body.meta.fallbackReason).toBe('AI_UNAVAILABLE');
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });
});
