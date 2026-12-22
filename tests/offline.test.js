/**
 * tests/offline.test.js
 * ---------------------------------------------------------------------------
 * Tests for Phase 14:
 *   - GET /api/offline/bundle
 *   - GET /api/offline/bundle/meta
 *   - GET /api/offline/sync
 *   - POST /api/offline/sync
 *
 * All content lives in a dedicated topic `offline-test-topic` created in
 * beforeAll and deleted in afterAll.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const Flashcard = require('../models/Flashcard');
const RevisionNote = require('../models/RevisionNote');
const ClientProgress = require('../models/ClientProgress');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

const TEST_TOPIC_SLUG = 'offline-test-topic';
const TEST_ANON_PREFIX = 'offline-test-';
const anonId = (suffix = '1') => `${TEST_ANON_PREFIX}${suffix}`;
const ALL_ANONS = [anonId('1'), anonId('2'), anonId('3')];

let subject = null;
let testTopic = null;
const createdQuestionIds = [];
const createdFlashcardIds = [];
const createdNoteIds = [];

function makeQuestion(i) {
  return {
    stem: `OFFLINE TEST Q${i}: Which answer is correct for question ${i}?`,
    options: [
      { label: 'A', text: `Option A for ${i}` },
      { label: 'B', text: `Option B for ${i}` },
      { label: 'C', text: `Option C for ${i}` },
      { label: 'D', text: `Option D for ${i}` },
    ],
    correctOption: 'A',
    explanation: `Explanation for question ${i}. Correct is A.`,
    difficulty: 'intermediate',
    questionType: 'mcq',
    source: 'manual',
    verified: true,
  };
}

async function ensureTestTopic(subjectId) {
  let t = await Topic.findOne({ subject: subjectId, slug: TEST_TOPIC_SLUG });
  if (!t) {
    t = await Topic.create({
      name: 'Offline Test Topic',
      slug: TEST_TOPIC_SLUG,
      subject: subjectId,
      order: 999,
      isActive: true,
    });
  }
  await Question.deleteMany({ topic: t._id });
  await Flashcard.deleteMany({ topic: t._id });
  await RevisionNote.deleteMany({ topic: t._id });
  return t;
}

beforeAll(async () => {
  await connectDatabase();

  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  if (!subject) {
    throw new Error('No seeded Cardiology subject. Run `npm run seed` before `npm test`.');
  }

  testTopic = await ensureTestTopic(subject._id);
  await ClientProgress.deleteMany({ anonymousId: { $in: ALL_ANONS } });

  for (let i = 0; i < 3; i += 1) {
    const q = await Question.create({
      ...makeQuestion(i),
      subject: subject._id,
      topic: testTopic._id,
    });
    createdQuestionIds.push(q._id);
  }

  for (let i = 0; i < 2; i += 1) {
    const f = await Flashcard.create({
      front: `OFFLINE TEST Card ${i}: what is X?`,
      back: `Answer ${i}.`,
      subject: subject._id,
      topic: testTopic._id,
      difficulty: 'intermediate',
      source: 'manual',
      verified: true,
    });
    createdFlashcardIds.push(f._id);
  }

  for (let i = 0; i < 2; i += 1) {
    const n = await RevisionNote.create({
      title: `OFFLINE TEST Note ${i}: Heart Failure summary ${i}`,
      slug: `offline-test-note-${i}`,
      subject: subject._id,
      topic: testTopic._id,
      content: `## Definition\nHeart failure is a clinical syndrome. ${'word '.repeat(100)}`,
      keyPoints: [`Key point ${i}`],
      source: 'manual',
      verified: true,
    });
    createdNoteIds.push(n._id);
  }
}, 60000);

afterAll(async () => {
  await ClientProgress.deleteMany({ anonymousId: { $in: ALL_ANONS } });
  if (createdQuestionIds.length) {
    await Question.deleteMany({ _id: { $in: createdQuestionIds } });
  }
  if (createdFlashcardIds.length) {
    await Flashcard.deleteMany({ _id: { $in: createdFlashcardIds } });
  }
  if (createdNoteIds.length) {
    await RevisionNote.deleteMany({ _id: { $in: createdNoteIds } });
  }
  if (testTopic) {
    await Topic.deleteOne({ _id: testTopic._id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Phase 14 — offline bundle', () => {
  test('GET /api/offline/bundle returns the expected shape', async () => {
    const res = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2&flashcardCount=1&noteCount=1`
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bundleVersion).toBeTruthy();
    expect(res.body.data.generatedAt).toBeTruthy();
    expect(res.body.data.subject.slug).toBe('cardiology');
    expect(Array.isArray(res.body.data.topics)).toBe(true);
    expect(Array.isArray(res.body.data.questions)).toBe(true);
    expect(Array.isArray(res.body.data.answers)).toBe(true);
    expect(Array.isArray(res.body.data.flashcards)).toBe(true);
    expect(Array.isArray(res.body.data.revisionNotes)).toBe(true);
    expect(res.body.data.meta.estimatedSizeBytes).toBeGreaterThan(0);
  });

  test('answers array is separated and includes all questionIds', async () => {
    const res = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2`
    );
    const qIds = res.body.data.questions.map((q) => String(q._id)).sort();
    const aIds = res.body.data.answers.map((a) => String(a.questionId)).sort();
    expect(aIds).toEqual(qIds);
    res.body.data.answers.forEach((a) => {
      expect(a.correctOption).toBe('A');
      expect(a.explanation).toBeTruthy();
    });
  });

  test('answer-safe questions do NOT expose correctOption or explanation', async () => {
    const res = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2`
    );
    res.body.data.questions.forEach((q) => {
      expect(q.correctOption).toBeUndefined();
      expect(q.explanation).toBeUndefined();
      expect(q.stem).toBeTruthy();
      expect(q.options.length).toBe(4);
    });
  });

  test('bundleVersion is stable across identical calls', async () => {
    const first = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2`
    );
    const second = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2`
    );
    expect(first.body.data.bundleVersion).toBe(second.body.data.bundleVersion);
  });

  test('meta and bundle return the same bundleVersion for the same filter', async () => {
    const meta = await request(app).get(
      `/api/offline/bundle/meta?subject=cardiology&topic=${TEST_TOPIC_SLUG}`
    );
    const bundle = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=2`
    );
    expect(meta.status).toBe(200);
    expect(bundle.status).toBe(200);
    expect(meta.body.data.bundleVersion).toBe(bundle.body.data.bundleVersion);
  });

  test('404 for unknown subject', async () => {
    const res = await request(app).get('/api/offline/bundle?subject=no-such-subject');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('UNKNOWN_SUBJECT');
  });

  test('404 for unknown topic within subject', async () => {
    const res = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=no-such-topic`
    );
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('UNKNOWN_TOPIC');
  });

  test('GET /api/offline/bundle/meta returns version without payload', async () => {
    const res = await request(app).get(
      `/api/offline/bundle/meta?subject=cardiology&topic=${TEST_TOPIC_SLUG}`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.bundleVersion).toBeTruthy();
    expect(res.body.data.meta.questionCount).toBeGreaterThanOrEqual(1);
    expect(res.body.data.questions).toBeUndefined();
    expect(res.body.data.answers).toBeUndefined();
  });
});

describeIfDb('Phase 14 — sync endpoints', () => {
  test('GET /api/offline/sync without X-Anonymous-Id returns 400', async () => {
    const res = await request(app).get('/api/offline/sync');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_ANONYMOUS_ID');
  });

  test('POST /api/offline/sync without X-Anonymous-Id returns 400', async () => {
    const res = await request(app).post('/api/offline/sync').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_ANONYMOUS_ID');
  });

  test('GET for a fresh anonymousId returns an empty skeleton', async () => {
    const res = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', anonId('1'));
    expect(res.status).toBe(200);
    expect(res.body.data.exists).toBe(false);
    expect(res.body.data.sessions).toEqual([]);
    expect(res.body.data.mistakes).toEqual([]);
    expect(res.body.data.bookmarks).toEqual([]);
  });

  test('POST creates a new progress document on first sync', async () => {
    const payload = {
      bundleVersion: 'test-version-1',
      sessions: [
        {
          sessionId: 'offline-abc',
          mode: 'practice',
          status: 'submitted',
          subjectName: 'Cardiology',
          subjectSlug: 'cardiology',
          topicName: 'Offline Test Topic',
          topicSlug: TEST_TOPIC_SLUG,
          startedAt: '2025-01-01T10:00:00.000Z',
          submittedAt: '2025-01-01T10:15:00.000Z',
          totalQuestions: 5,
          correct: 4,
          incorrect: 1,
          unanswered: 0,
          scorePercentage: 80,
          isOffline: true,
        },
      ],
      mistakes: [
        {
          questionId: String(createdQuestionIds[0]),
          timesWrong: 1,
          lastWrongAt: '2025-01-01T10:15:00.000Z',
          stem: 'Test stem',
          correctOption: 'A',
          explanation: 'Test explanation',
          subjectSlug: 'cardiology',
          topicSlug: TEST_TOPIC_SLUG,
        },
      ],
      bookmarks: [String(createdQuestionIds[1])],
      preferences: { theme: 'dark', defaultDifficulty: 'advanced' },
    };

    const res = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('1'))
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.data.sessions).toBe(1);
    expect(res.body.data.mistakes).toBe(1);
    expect(res.body.data.bookmarks).toBe(1);
    expect(res.body.data.preferences.theme).toBe('dark');
    expect(res.body.data.lastBundleVersion).toBe('test-version-1');
  });

  test('GET after sync returns the stored progress', async () => {
    const res = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', anonId('1'));
    expect(res.status).toBe(200);
    expect(res.body.data.exists).toBe(true);
    expect(res.body.data.sessions.length).toBe(1);
    expect(res.body.data.mistakes.length).toBe(1);
    expect(res.body.data.bookmarks.length).toBe(1);
  });

  test('re-sync is idempotent (same payload twice, same counts)', async () => {
    const payload = {
      sessions: [
        {
          sessionId: 'offline-idem',
          mode: 'practice',
          status: 'submitted',
          submittedAt: '2025-01-01T11:00:00.000Z',
          totalQuestions: 3,
          correct: 2,
          scorePercentage: 66.67,
        },
      ],
      bookmarks: [String(createdQuestionIds[0])],
    };

    const first = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send(payload);
    expect(first.status).toBe(200);
    const firstCounts = {
      sessions: first.body.data.sessions,
      bookmarks: first.body.data.bookmarks,
    };

    const second = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.sessions).toBe(firstCounts.sessions);
    expect(second.body.data.bookmarks).toBe(firstCounts.bookmarks);
  });

  test('merges mistakes by max(timesWrong) and max(lastWrongAt)', async () => {
    const qId = String(createdQuestionIds[0]);

    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('3'))
      .send({
        mistakes: [
          {
            questionId: qId,
            timesWrong: 1,
            lastWrongAt: '2025-01-01T10:00:00.000Z',
            stem: 'First stem',
          },
        ],
      });

    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('3'))
      .send({
        mistakes: [
          {
            questionId: qId,
            timesWrong: 3,
            lastWrongAt: '2025-01-05T10:00:00.000Z',
            stem: 'Second stem',
          },
        ],
      });

    const res = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', anonId('3'));
    const mistake = res.body.data.mistakes.find((m) => m.questionId === qId);
    expect(mistake).toBeDefined();
    expect(mistake.timesWrong).toBe(3);
    expect(new Date(mistake.lastWrongAt).toISOString()).toBe('2025-01-05T10:00:00.000Z');
    expect(mistake.stem).toBe('Second stem');
  });

  test('merges bookmarks via union', async () => {
    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send({ bookmarks: ['qA'] });
    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send({ bookmarks: ['qB', 'qA'] });

    const res = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', anonId('2'));
    const bookmarks = res.body.data.bookmarks;
    expect(bookmarks).toContain('qA');
    expect(bookmarks).toContain('qB');
    expect(new Set(bookmarks).size).toBe(bookmarks.length);
  });

  test('preferences merge — incoming wins for provided fields', async () => {
    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send({ preferences: { theme: 'light', defaultDifficulty: 'beginner' } });

    await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('2'))
      .send({ preferences: { theme: 'dark' } });

    const res = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', anonId('2'));
    expect(res.body.data.preferences.theme).toBe('dark');
    expect(res.body.data.preferences.defaultDifficulty).toBe('beginner');
  });

  test('rejects invalid anonymousId format', async () => {
    const res = await request(app).post('/api/offline/sync').set('X-Anonymous-Id', 'ab').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ANONYMOUS_ID');
  });

  test('rejects payload with invalid shape', async () => {
    const res = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('1'))
      .send({ sessions: 'not-an-array' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('enforces max counts (sessions cap)', async () => {
    const sessions = [];
    for (let i = 0; i < 250; i += 1) {
      sessions.push({
        sessionId: `cap-session-${i}`,
        mode: 'practice',
        status: 'submitted',
        submittedAt: new Date(Date.now() - i * 1000).toISOString(),
        totalQuestions: 1,
        correct: 1,
        scorePercentage: 100,
      });
    }

    const res = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', anonId('1'))
      .send({ sessions });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describeIfDb('Phase 14 — merge helper units', () => {
  const { mergeSessions, mergeMistakes, mergeBookmarks } = require('../services/syncService');

  test('mergeSessions prefers newer submittedAt', () => {
    const existing = [{ sessionId: 'a', submittedAt: '2025-01-01T10:00:00.000Z', correct: 1 }];
    const incoming = [{ sessionId: 'a', submittedAt: '2025-01-02T10:00:00.000Z', correct: 5 }];
    const merged = mergeSessions(existing, incoming);
    expect(merged.length).toBe(1);
    expect(merged[0].correct).toBe(5);
  });

  test('mergeMistakes takes max timesWrong', () => {
    const existing = [{ questionId: 'q1', timesWrong: 2 }];
    const incoming = [{ questionId: 'q1', timesWrong: 5 }];
    const merged = mergeMistakes(existing, incoming);
    expect(merged.length).toBe(1);
    expect(merged[0].timesWrong).toBe(5);
  });

  test('mergeBookmarks unions and deduplicates', () => {
    const merged = mergeBookmarks(['a', 'b'], ['b', 'c']);
    expect(merged).toContain('a');
    expect(merged).toContain('b');
    expect(merged).toContain('c');
    expect(new Set(merged).size).toBe(merged.length);
  });
});
