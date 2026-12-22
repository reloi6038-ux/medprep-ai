/**
 * tests/aiServices.test.js
 * ---------------------------------------------------------------------------
 * Offline tests for the Phase 8 building blocks: parser, validator, hash,
 * cache, prompt builder. No network and no database required.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const ApiError = require('../utils/ApiError');
const { parseJson, stripCodeFences, extractJson } = require('../services/responseParser');
const { validateQuestion } = require('../services/questionValidator');
const { computeQuestionHash, jaccard, stemTokens } = require('../utils/questionHash');
const cache = require('../services/generationCache');
const { buildQuestionPrompt, QUESTION_ARRAY_SCHEMA } = require('../services/promptBuilder');

const validRaw = () => ({
  stem: 'A 68-year-old man presents with orthopnoea and bilateral basal crepitations. What is the most likely diagnosis?',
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
  tags: ['heart failure'],
});

describe('Phase 8 — response parser', () => {
  test('parses a plain JSON array', () => {
    const result = parseJson('[{"stem":"hello"}]');
    expect(Array.isArray(result)).toBe(true);
    expect(result[0].stem).toBe('hello');
  });

  test('strips markdown code fences', () => {
    const result = parseJson('```json\n[{"stem":"hello"}]\n```');
    expect(result[0].stem).toBe('hello');
  });

  test('repairs trailing commas', () => {
    const result = parseJson('[{"stem":"hello",},]');
    expect(result[0].stem).toBe('hello');
  });

  test('throws AI_INVALID_RESPONSE on garbage', () => {
    let error;
    try {
      parseJson('this is definitely not json');
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('AI_INVALID_RESPONSE');
    expect(error.status).toBe(502);
  });

  test('stripCodeFences and extractJson are exposed', () => {
    expect(stripCodeFences('```\nabc\n```')).toBe('abc');
    expect(extractJson('prefix [1,2,3] suffix')).toBe('[1,2,3]');
  });
});

describe('Phase 8 — question validator', () => {
  test('accepts a valid question and normalises it', () => {
    const result = validateQuestion(validRaw(), {
      difficulty: 'intermediate',
      questionType: 'mcq',
    });
    expect(result.valid).toBe(true);
    expect(result.normalized.options.length).toBe(4);
    expect(result.normalized.correctOption).toBe('A');
  });

  test('rejects a question with three options', () => {
    const raw = validRaw();
    raw.options = raw.options.slice(0, 3);
    const result = validateQuestion(raw);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/4 options/);
  });

  test('rejects duplicate option labels', () => {
    const raw = validRaw();
    raw.options[1].label = 'A';
    const result = validateQuestion(raw);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/labelled A, B, C, D/);
  });

  test('rejects a missing explanation', () => {
    const raw = validRaw();
    raw.explanation = '';
    const result = validateQuestion(raw);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/explanation/);
  });

  test('rejects a correctOption that matches no option label', () => {
    const raw = validRaw();
    raw.correctOption = 'E';
    const result = validateQuestion(raw);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/correctOption/);
  });

  test('normalises lowercase and "Option A" labels', () => {
    const raw = validRaw();
    raw.correctOption = 'option a';
    raw.options[0].label = 'A.';
    const result = validateQuestion(raw);
    expect(result.valid).toBe(true);
    expect(result.normalized.correctOption).toBe('A');
    expect(result.normalized.options[0].label).toBe('A');
  });

  test('overrides AI difficulty with the requested difficulty', () => {
    const raw = validRaw();
    raw.difficulty = 'beginner';
    const result = validateQuestion(raw, { difficulty: 'advanced' });
    expect(result.valid).toBe(true);
    expect(result.normalized.difficulty).toBe('advanced');
  });
});

describe('Phase 8 — question hash and similarity', () => {
  test('hash is stable and order-independent for options', () => {
    const options = validRaw().options;
    const reversed = [...options].reverse();
    expect(computeQuestionHash(validRaw().stem, options)).toBe(
      computeQuestionHash(validRaw().stem, reversed)
    );
  });

  test('jaccard returns 1 for identical token sets and 0 for disjoint sets', () => {
    expect(
      jaccard(stemTokens('heart failure treatment'), stemTokens('heart failure treatment'))
    ).toBe(1);
    expect(jaccard(stemTokens('heart failure'), stemTokens('renal calculi'))).toBe(0);
  });
});

describe('Phase 8 — generation cache', () => {
  beforeEach(() => cache.clear());

  test('stores and retrieves a value', () => {
    cache.set('k', { questions: [1, 2] });
    expect(cache.get('k')).toEqual({ questions: [1, 2] });
  });

  test('clear removes everything', () => {
    cache.set('k', { questions: [1] });
    cache.clear();
    expect(cache.get('k')).toBeNull();
  });
});

describe('Phase 8 — prompt builder', () => {
  test('prompt mentions subject, topic, count and the four-option rule', () => {
    const prompt = buildQuestionPrompt({
      subjectName: 'Cardiology',
      topicName: 'Heart Failure',
      difficulty: 'intermediate',
      questionType: 'mcq',
      count: 5,
    });
    expect(prompt).toContain('Cardiology');
    expect(prompt).toContain('Heart Failure');
    expect(prompt).toContain('5');
    expect(prompt).toMatch(/four options labelled A, B, C and D/);
  });

  test('schema requires the expected question fields', () => {
    expect(QUESTION_ARRAY_SCHEMA.type).toBeDefined();
    expect(QUESTION_ARRAY_SCHEMA.items.required).toContain('correctOption');
  });
});
