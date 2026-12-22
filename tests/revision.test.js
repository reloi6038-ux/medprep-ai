/**
 * tests/revision.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 13 endpoints:
 *   - GET /api/revision-notes + /:idOrSlug
 *   - GET /api/flashcards + /random + /:id
 *   - POST /api/ai/revision-notes/generate (mocked Gemini)
 *   - POST /api/ai/flashcards/generate (mocked Gemini)
 *
 * Suite skips if the DB has no seeded Cardiology subject.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const app = require('../app');
const { generateJson } = require('../services/geminiClient');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const RevisionNote = require('../models/RevisionNote');
const Flashcard = require('../models/Flashcard');
const AIGeneration = require('../models/AIGeneration');
const cache = require('../services/generationCache');

const testStartedAt = new Date();
const createdNoteIds = [];
const createdFlashcardIds = [];

function mockGemini(payload) {
  return {
    text: typeof payload === 'string' ? payload : JSON.stringify(payload),
    model: 'test-model',
    responseTimeMs: 42,
    tokens: { prompt: 100, completion: 200, total: 300 },
  };
}

function makeNote(overrides = {}) {
  return {
    title: 'REVISION TEST — Heart Failure Overview',
    summary: 'Concise summary of heart failure for medical trainees.',
    content:
      '## Definition\nHeart failure is a clinical syndrome.\n\n' +
      '## Epidemiology\nCommon in the elderly.\n\n' +
      '## Aetiology\nIschaemic heart disease is the leading cause.\n\n' +
      '## Clinical Features\nDyspnoea, orthopnoea, PND, peripheral oedema.\n\n' +
      '## Management\nACE inhibitors, beta blockers, diuretics.\n\n' +
      'This is a test note used to verify the AI revision endpoint. The content is\n' +
      'long enough to satisfy the validator minimum of 200 characters. ' +
      'More text to ensure we cross the 200-character minimum content length.\n',
    keyPoints: [
      'HF is a clinical syndrome',
      'Ischaemic heart disease is the leading cause in the elderly',
      'ACE inhibitors improve mortality',
    ],
    ...overrides,
  };
}

function makeFlashcards(count) {
  const cards = [];
  for (let i = 0; i < count; i += 1) {
    cards.push({
      front: `REVISION TEST Q${i}: What is the mechanism of drug class ${i}?`,
      back: `Answer for card ${i}: relaxes vascular smooth muscle.`,
      difficulty: 'intermediate',
      tags: ['heart failure'],
    });
  }
  return cards;
}

beforeAll(async () => {
  await connectDatabase();

  const subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  if (!subject) {
    console.warn('\n[tests/revision.test.js] No seeded Cardiology — skipping.\n');
    return;
  }

  await RevisionNote.deleteMany({ title: /^REVISION TEST/ });
  await Flashcard.deleteMany({ front: /^REVISION TEST/ });
  await AIGeneration.deleteMany({ createdAt: { $gte: testStartedAt } });
}, 60000);

afterAll(async () => {
  await RevisionNote.deleteMany({ title: /^REVISION TEST/ });
  await Flashcard.deleteMany({ front: /^REVISION TEST/ });
  if (createdNoteIds.length) {
    await RevisionNote.deleteMany({ _id: { $in: createdNoteIds } });
  }
  if (createdFlashcardIds.length) {
    await Flashcard.deleteMany({ _id: { $in: createdFlashcardIds } });
  }
  await AIGeneration.deleteMany({ createdAt: { $gte: testStartedAt } });
  await disconnectDatabase();
}, 30000);

beforeEach(() => {
  generateJson.mockReset();
  cache.clear();
});

const env = require('../config/env');
const describeIfSeeded = () =>
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

describeIfSeeded()('Phase 13 — revision notes and flashcards', () => {
  describe('POST /api/ai/revision-notes/generate', () => {
    test('generates a note from mocked Gemini', async () => {
      generateJson.mockResolvedValue(mockGemini(makeNote()));

      const res = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        style: 'standard',
        wordCount: 800,
        bypassCache: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toMatch(/REVISION TEST/);
      expect(res.body.data.slug).toBeTruthy();
      expect(res.body.data.content).toBeTruthy();
      expect(res.body.data.content.length).toBeGreaterThanOrEqual(200);
      expect(res.body.data.keyPoints.length).toBeGreaterThanOrEqual(3);
      expect(res.body.data.source).toBe('ai');
      expect(res.body.data.verified).toBe(false);
      expect(res.body.meta.existingNote).toBe(false);
      expect(res.body.meta.model).toBe('test-model');
      expect(res.body.disclaimer).toMatch(/education/i);

      createdNoteIds.push(res.body.data._id);
    });

    test('returns 502 AI_INVALID_RESPONSE on malformed JSON', async () => {
      generateJson.mockResolvedValue(mockGemini('not json at all'));

      const res = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });

      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_INVALID_RESPONSE');
    });

    test('returns 502 AI_NO_VALID_NOTE when validation fails', async () => {
      generateJson.mockResolvedValue(
        mockGemini({
          title: 'X', // too short
          content: 'too short',
          keyPoints: [],
        })
      );

      const res = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });

      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_NO_VALID_NOTE');
    });

    test('returns existing note on duplicate slug (existingNote: true)', async () => {
      const payload = makeNote({ title: 'REVISION TEST — Duplicate Slug' });
      generateJson.mockResolvedValue(mockGemini(payload));

      const first = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });
      expect(first.status).toBe(201);
      expect(first.body.meta.existingNote).toBe(false);
      const firstId = first.body.data._id;
      createdNoteIds.push(firstId);

      generateJson.mockResolvedValue(mockGemini(payload));
      const second = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });

      expect(second.status).toBe(201);
      expect(second.body.meta.existingNote).toBe(true);
      expect(String(second.body.data._id)).toBe(String(firstId));
    });

    test('writes an AIGeneration audit with contentType=revision-note', async () => {
      generateJson.mockResolvedValue(
        mockGemini(makeNote({ title: 'REVISION TEST — Audit Check' }))
      );

      const res = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });
      createdNoteIds.push(res.body.data._id);

      const audit = await AIGeneration.findOne({
        contentType: 'revision-note',
        status: 'success',
      })
        .sort({ createdAt: -1 })
        .lean();

      expect(audit).toBeDefined();
      expect(audit.tokensUsed.total).toBe(300);
      expect(audit.questionsGenerated.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('GET /api/revision-notes', () => {
    test('lists notes and filters by subject', async () => {
      const res = await request(app).get('/api/revision-notes?subject=cardiology&limit=20');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toBeDefined();
      // List view should not include heavy content
      if (res.body.data.length > 0) {
        expect(res.body.data[0].content).toBeUndefined();
      }
    });

    test('GET /:id returns full note with content', async () => {
      generateJson.mockResolvedValue(
        mockGemini(makeNote({ title: 'REVISION TEST — Fetch By Id' }))
      );
      const create = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });
      const id = create.body.data._id;
      createdNoteIds.push(id);

      const res = await request(app).get(`/api/revision-notes/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(id);
      expect(res.body.data.content).toBeTruthy();
      expect(res.body.data.content.length).toBeGreaterThanOrEqual(200);
    });

    test('GET /:slug returns full note', async () => {
      generateJson.mockResolvedValue(
        mockGemini(makeNote({ title: 'REVISION TEST — Fetch By Slug' }))
      );
      const create = await request(app).post('/api/ai/revision-notes/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        bypassCache: true,
      });
      const slug = create.body.data.slug;
      createdNoteIds.push(create.body.data._id);

      const res = await request(app).get(`/api/revision-notes/${slug}`);
      expect(res.status).toBe(200);
      expect(res.body.data.slug).toBe(slug);
    });

    test('GET returns 404 for unknown id/slug', async () => {
      const res = await request(app).get('/api/revision-notes/does-not-exist-xyz');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/ai/flashcards/generate', () => {
    test('generates flashcards from mocked Gemini', async () => {
      generateJson.mockResolvedValue(mockGemini(makeFlashcards(4)));

      const res = await request(app).post('/api/ai/flashcards/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        count: 4,
        bypassCache: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBe(4);
      expect(res.body.data[0].front).toMatch(/^REVISION TEST/);
      expect(res.body.data[0].back).toBeTruthy();
      expect(res.body.data[0].source).toBe('ai');
      expect(res.body.meta.generated).toBe(4);
      expect(res.body.meta.duplicates).toBe(0);
      expect(res.body.disclaimer).toMatch(/education/i);

      res.body.data.forEach((card) => createdFlashcardIds.push(card._id));
    });

    test('returns 502 AI_NO_VALID_FLASHCARDS on invalid payloads', async () => {
      generateJson.mockResolvedValue(
        mockGemini([
          { front: 'x', back: 'y' }, // too short
          { front: 'still short', back: '' },
        ])
      );

      const res = await request(app).post('/api/ai/flashcards/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        count: 2,
        bypassCache: true,
      });

      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_NO_VALID_FLASHCARDS');
    });

    test('detects duplicates within a batch', async () => {
      const dup = makeFlashcards(1)[0];
      generateJson.mockResolvedValue(mockGemini([dup, dup, dup]));

      const res = await request(app).post('/api/ai/flashcards/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        count: 3,
        bypassCache: true,
      });

      expect(res.status).toBe(201);
      expect(res.body.meta.generated).toBe(1);
      expect(res.body.meta.duplicates).toBe(2);

      res.body.data.forEach((card) => createdFlashcardIds.push(card._id));
    });

    test('writes an AIGeneration audit with contentType=flashcard', async () => {
      generateJson.mockResolvedValue(mockGemini(makeFlashcards(2)));

      const res = await request(app).post('/api/ai/flashcards/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        count: 2,
        bypassCache: true,
      });
      res.body.data.forEach((card) => createdFlashcardIds.push(card._id));

      const audit = await AIGeneration.findOne({
        contentType: 'flashcard',
        status: 'success',
      })
        .sort({ createdAt: -1 })
        .lean();

      expect(audit).toBeDefined();
      expect(audit.questionsGenerated.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('GET /api/flashcards and /random', () => {
    test('list returns flashcards with pagination meta', async () => {
      generateJson.mockResolvedValue(mockGemini(makeFlashcards(3)));
      const created = await request(app).post('/api/ai/flashcards/generate').send({
        subject: 'cardiology',
        topic: 'heart-failure',
        difficulty: 'intermediate',
        count: 3,
        bypassCache: true,
      });
      created.body.data.forEach((card) => createdFlashcardIds.push(card._id));

      const res = await request(app).get('/api/flashcards?subject=cardiology&limit=10');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
    });

    test('random endpoint returns sampled cards', async () => {
      const res = await request(app).get(
        '/api/flashcards/random?subject=cardiology&topic=heart-failure&count=2'
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeLessThanOrEqual(2);
      expect(res.body.meta.requested).toBe(2);
    });

    test('GET /:id returns one card', async () => {
      const id = createdFlashcardIds[0];
      if (!id) return;

      const res = await request(app).get(`/api/flashcards/${id}`);
      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(String(id));
      expect(res.body.data.front).toBeTruthy();
    });

    test('GET /:id returns 404 for unknown id', async () => {
      const res = await request(app).get('/api/flashcards/aaaaaaaaaaaaaaaaaaaaaaaa');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('Route ordering', () => {
    test('/random is not treated as an id', async () => {
      const res = await request(app).get('/api/flashcards/random?count=1');
      expect(res.status).toBe(200);
      expect(res.body.error).toBeUndefined();
      expect(res.body.meta).toBeDefined();
    });
  });
});
