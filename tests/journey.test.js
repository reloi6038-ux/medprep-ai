/**
 * tests/journey.test.js
 * ---------------------------------------------------------------------------
 * End-to-end "user journey" tests. These walk the whole register-less
 * workflow from browsing subjects through submitting an exam and viewing
 * history and mistakes, then through the offline bundle → sync flow.
 *
 * Uses a dedicated test topic so seeded content cannot pollute results.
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
const ExamSession = require('../models/ExamSession');
const ClientProgress = require('../models/ClientProgress');

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

const TEST_TOPIC_SLUG = 'journey-test-topic';
const JOURNEY_ANON = 'journey-test-user';
const OFFLINE_ANON = 'journey-offline-user';

let subject = null;
let testTopic = null;
const createdQuestionIds = [];

function makeQuestion(i) {
  return {
    stem: `JOURNEY TEST Q${i}: Which is correct for question ${i}?`,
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
      name: 'Journey Test Topic',
      slug: TEST_TOPIC_SLUG,
      subject: subjectId,
      order: 999,
      isActive: true,
    });
  }
  await Question.deleteMany({ topic: t._id });
  return t;
}

beforeAll(async () => {
  await connectDatabase();

  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  if (!subject) {
    throw new Error('No seeded Cardiology subject. Run `npm run seed` before `npm test`.');
  }

  testTopic = await ensureTestTopic(subject._id);

  await ExamSession.deleteMany({ anonymousId: { $in: [JOURNEY_ANON, OFFLINE_ANON] } });
  await ClientProgress.deleteMany({ anonymousId: { $in: [JOURNEY_ANON, OFFLINE_ANON] } });

  for (let i = 0; i < 5; i += 1) {
    const doc = await Question.create({
      ...makeQuestion(i),
      subject: subject._id,
      topic: testTopic._id,
    });
    createdQuestionIds.push(doc._id);
  }
}, 60000);

afterAll(async () => {
  await ExamSession.deleteMany({ anonymousId: { $in: [JOURNEY_ANON, OFFLINE_ANON] } });
  await ClientProgress.deleteMany({ anonymousId: { $in: [JOURNEY_ANON, OFFLINE_ANON] } });
  if (createdQuestionIds.length) {
    await Question.deleteMany({ _id: { $in: createdQuestionIds } });
  }
  if (testTopic) {
    await Topic.deleteOne({ _id: testTopic._id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Full user journey (no registration)', () => {
  test('browse subjects → take exam → view results → history → mistakes', async () => {
    // 1. User opens the app and browses subjects
    const subjectsRes = await request(app).get('/api/subjects');
    expect(subjectsRes.status).toBe(200);
    expect(subjectsRes.body.data.length).toBeGreaterThan(0);

    // 2. User opens Cardiology and sees its topics
    const subjectRes = await request(app).get('/api/subjects/cardiology');
    expect(subjectRes.status).toBe(200);
    expect(subjectRes.body.data.topics.length).toBeGreaterThan(0);

    // 3. User starts a practice exam on the test topic (3 questions)
    const examCreate = await request(app)
      .post('/api/exams')
      .set('X-Anonymous-Id', JOURNEY_ANON)
      .send({
        mode: 'practice',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 3,
      });
    expect(examCreate.status).toBe(201);
    const sessionId = examCreate.body.data.session._id;
    const questions = examCreate.body.data.questions;
    expect(questions.length).toBe(3);

    // 4. User answers 2 correct (A) and 1 wrong (B)
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[0]._id, selected: 'A' });
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[1]._id, selected: 'A' });
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[2]._id, selected: 'B' });

    // 5. User submits
    const submit = await request(app).post(`/api/exams/${sessionId}/submit`);
    expect(submit.status).toBe(200);
    expect(submit.body.data.results.total).toBe(3);
    expect(submit.body.data.results.correct).toBe(2);
    expect(submit.body.data.results.incorrect).toBe(1);
    expect(submit.body.data.results.unanswered).toBe(0);

    // 6. User views the detailed results
    const results = await request(app).get(`/api/exams/${sessionId}/results`);
    expect(results.status).toBe(200);
    expect(results.body.data.summary.scorePercentage).toBeCloseTo(66.67, 1);
    expect(results.body.data.questions.length).toBe(3);

    // 7. User opens history — the session appears
    const history = await request(app)
      .get('/api/exams/history')
      .set('X-Anonymous-Id', JOURNEY_ANON);
    expect(history.status).toBe(200);
    expect(history.body.meta.total).toBe(1);

    // 8. User opens mistake review — 1 wrong answer surfaces
    const mistakes = await request(app)
      .get('/api/exams/mistakes')
      .set('X-Anonymous-Id', JOURNEY_ANON);
    expect(mistakes.status).toBe(200);
    expect(mistakes.body.meta.totalMistakes).toBe(1);
    expect(mistakes.body.data.length).toBe(1);
    expect(mistakes.body.data[0].correctOption).toBe('A');
    expect(mistakes.body.data[0].explanation).toBeTruthy();
  });

  test('offline bundle → submit offline quiz → sync → pull', async () => {
    // 1. Client checks for a bundle update
    const meta = await request(app).get(
      `/api/offline/bundle/meta?subject=cardiology&topic=${TEST_TOPIC_SLUG}`
    );
    expect(meta.status).toBe(200);
    expect(meta.body.data.bundleVersion).toBeTruthy();
    expect(meta.body.data.meta.questionCount).toBeGreaterThanOrEqual(1);

    // 2. Client downloads the bundle
    const bundle = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=5`
    );
    expect(bundle.status).toBe(200);
    expect(bundle.body.data.questions.length).toBeGreaterThanOrEqual(1);
    expect(bundle.body.data.answers.length).toBe(bundle.body.data.questions.length);

    const versionFromMeta = meta.body.data.bundleVersion;
    const versionFromBundle = bundle.body.data.bundleVersion;
    expect(versionFromBundle).toBe(versionFromMeta);

    // 3. Client simulates an offline quiz using the first question
    const firstQ = bundle.body.data.questions[0];
    const firstAnswer = bundle.body.data.answers.find(
      (a) => String(a.questionId) === String(firstQ._id)
    );
    expect(firstAnswer).toBeDefined();
    expect(firstAnswer.correctOption).toBe('A');

    const syncPayload = {
      bundleVersion: versionFromBundle,
      sessions: [
        {
          sessionId: 'journey-offline-session-1',
          mode: 'practice',
          status: 'submitted',
          subjectName: 'Cardiology',
          subjectSlug: 'cardiology',
          topicName: 'Journey Test Topic',
          topicSlug: TEST_TOPIC_SLUG,
          startedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
          submittedAt: new Date().toISOString(),
          totalQuestions: 1,
          correct: 1,
          incorrect: 0,
          unanswered: 0,
          scorePercentage: 100,
          isOffline: true,
        },
      ],
      mistakes: [],
      bookmarks: [String(firstQ._id)],
      preferences: { theme: 'dark', defaultDifficulty: 'advanced' },
    };

    // 4. Client pushes progress when back online
    const sync = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', OFFLINE_ANON)
      .send(syncPayload);
    expect(sync.status).toBe(200);
    expect(sync.body.data.sessions).toBe(1);
    expect(sync.body.data.bookmarks).toBe(1);
    expect(sync.body.data.preferences.theme).toBe('dark');
    expect(sync.body.data.lastBundleVersion).toBe(versionFromBundle);

    // 5. Client pulls to confirm the server state
    const pull = await request(app).get('/api/offline/sync').set('X-Anonymous-Id', OFFLINE_ANON);
    expect(pull.status).toBe(200);
    expect(pull.body.data.exists).toBe(true);
    expect(pull.body.data.sessions.length).toBe(1);
    expect(pull.body.data.sessions[0].sessionId).toBe('journey-offline-session-1');
    expect(pull.body.data.bookmarks).toContain(String(firstQ._id));
    expect(pull.body.data.preferences.theme).toBe('dark');

    // 6. A second push without new data is idempotent
    const sync2 = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', OFFLINE_ANON)
      .send(syncPayload);
    expect(sync2.status).toBe(200);
    expect(sync2.body.data.sessions).toBe(1);
    expect(sync2.body.data.bookmarks).toBe(1);
  });
});
