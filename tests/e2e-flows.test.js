/**
 * tests/e2e-flows.test.js
 * ---------------------------------------------------------------------------
 * End-to-end journeys across multiple API surfaces. Each journey is
 * independent — it creates its own isolated topic + questions + anonymousId,
 * then cleans up in the finally block.
 *
 * Skips when there's no database.
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

jest.mock('../services/geminiClient', () => ({
  generateJson: jest.fn(),
}));

const request = require('supertest');
const app = require('../app');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const ExamSession = require('../models/ExamSession');
const ClientProgress = require('../models/ClientProgress');

const hasDb =
  Boolean(env.mongoUri) && !env.mongoUri.includes('your_mongodb_connection_string');

const describeIfDb = hasDb ? describe : describe.skip;

const TEST_TOPIC_SLUG = 'e2e-test-topic-' + Date.now();
const TEST_ANON = 'e2e-test-anon-' + Date.now();

let subject = null;
let testTopic = null;
const questionIds = [];

function makeQuestion(i) {
  return {
    stem: `E2E TEST Q${i}: Which answer is correct for question ${i}?`,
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

beforeAll(async () => {
  await connectDatabase();

  subject = await Subject.findOne({ slug: 'cardiology', isActive: true }).lean();
  if (!subject) {
    throw new Error('No seeded Cardiology — run `npm run seed` before running tests.');
  }

  testTopic = await Topic.create({
    name: 'E2E Test Topic',
    slug: TEST_TOPIC_SLUG,
    subject: subject._id,
    order: 9999,
    isActive: true,
  });

  for (let i = 0; i < 5; i += 1) {
    const q = await Question.create({
      ...makeQuestion(i),
      subject: subject._id,
      topic: testTopic._id,
    });
    questionIds.push(q._id);
  }
}, 60000);

afterAll(async () => {
  await ExamSession.deleteMany({ anonymousId: TEST_ANON });
  await ClientProgress.deleteMany({ anonymousId: TEST_ANON });
  if (questionIds.length) {
    await Question.deleteMany({ _id: { $in: questionIds } });
  }
  if (testTopic) {
    await Topic.deleteOne({ _id: testTopic._id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('E2E — full quiz journey', () => {
  test('create exam → answer → submit → results → history → mistakes', async () => {
    // 1. Create a session
    const create = await request(app)
      .post('/api/exams')
      .set('X-Anonymous-Id', TEST_ANON)
      .send({
        mode: 'practice',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 3,
      });

    expect(create.status).toBe(201);
    const sessionId = create.body.data.session._id;
    const questions = create.body.data.questions;
    expect(questions.length).toBe(3);

    // 2. Answer two correct, one wrong
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[0]._id, selected: 'A' });
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[1]._id, selected: 'A' });
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[2]._id, selected: 'B' });

    // 3. Submit
    const submit = await request(app).post(`/api/exams/${sessionId}/submit`);
    expect(submit.status).toBe(200);
    expect(submit.body.data.results.correct).toBe(2);
    expect(submit.body.data.results.incorrect).toBe(1);

    // 4. Results endpoint returns same data
    const results = await request(app).get(`/api/exams/${sessionId}/results`);
    expect(results.status).toBe(200);
    expect(results.body.data.summary.correct).toBe(2);

    // 5. History shows the session
    const history = await request(app)
      .get('/api/exams/history')
      .set('X-Anonymous-Id', TEST_ANON);
    expect(history.status).toBe(200);
    expect(history.body.meta.total).toBeGreaterThanOrEqual(1);

    // 6. Mistakes shows the one wrong answer
    const mistakes = await request(app)
      .get('/api/exams/mistakes')
      .set('X-Anonymous-Id', TEST_ANON);
    expect(mistakes.status).toBe(200);
    expect(mistakes.body.meta.totalMistakes).toBe(1);
  });

  test('exam mode auto-submit on expiry', async () => {
    const create = await request(app)
      .post('/api/exams')
      .set('X-Anonymous-Id', TEST_ANON)
      .send({
        mode: 'exam',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 2,
        durationMinutes: 1,
      });
    const sessionId = create.body.data.session._id;
    const qid = create.body.data.questions[0]._id;

    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: qid, selected: 'A' });

    // Simulate time passing
    await ExamSession.updateOne(
      { _id: sessionId },
      { $set: { endsAt: new Date(Date.now() - 5000) } }
    );

    const state = await request(app).get(`/api/exams/${sessionId}`);
    expect(state.status).toBe(200);
    expect(state.body.data.session.status).toBe('expired');
    expect(state.body.data.results).toBeTruthy();
    expect(state.body.data.results.correct).toBe(1);
  });

  test('double-submit returns 409', async () => {
    const create = await request(app)
      .post('/api/exams')
      .set('X-Anonymous-Id', TEST_ANON)
      .send({
        mode: 'practice',
        subject: 'cardiology',
        topic: TEST_TOPIC_SLUG,
        count: 2,
      });
    const sid = create.body.data.session._id;

    const first = await request(app).post(`/api/exams/${sid}/submit`);
    expect(first.status).toBe(200);

    const second = await request(app).post(`/api/exams/${sid}/submit`);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_SUBMITTED');
  });
});

describeIfDb('E2E — offline bundle → sync journey', () => {
  test('download bundle → parse → sync progress → read back', async () => {
    // 1. Download bundle
    const bundle = await request(app).get(
      `/api/offline/bundle?subject=cardiology&topic=${TEST_TOPIC_SLUG}&questionCount=3`
    );
    expect(bundle.status).toBe(200);
    expect(bundle.body.data.bundleVersion).toBeTruthy();
    expect(bundle.body.data.questions.length).toBeGreaterThanOrEqual(1);
    expect(bundle.body.data.answers.length).toBe(bundle.body.data.questions.length);

    // 2. Answers are separated from question-safe content
    expect(bundle.body.data.questions[0].correctOption).toBeUndefined();
    expect(bundle.body.data.answers[0].correctOption).toBe('A');

    // 3. Build a sync payload (simulating an offline session)
    const syncPayload = {
      bundleVersion: bundle.body.data.bundleVersion,
      sessions: [
        {
          sessionId: 'e2e-offline-1',
          mode: 'practice',
          status: 'submitted',
          subjectName: 'Cardiology',
          subjectSlug: 'cardiology',
          topicSlug: TEST_TOPIC_SLUG,
          startedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
          submittedAt: new Date().toISOString(),
          totalQuestions: 3,
          correct: 2,
          incorrect: 1,
          unanswered: 0,
          scorePercentage: 66.67,
          isOffline: true,
        },
      ],
      bookmarks: [String(bundle.body.data.questions[0]._id)],
    };

    // 4. Push
    const push = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', TEST_ANON)
      .send(syncPayload);
    expect(push.status).toBe(200);
    expect(push.body.data.sessions).toBe(1);
    expect(push.body.data.bookmarks).toBe(1);

    // 5. Pull it back
    const pull = await request(app)
      .get('/api/offline/sync')
      .set('X-Anonymous-Id', TEST_ANON);
    expect(pull.status).toBe(200);
    expect(pull.body.data.exists).toBe(true);
    expect(pull.body.data.sessions[0].sessionId).toBe('e2e-offline-1');
  });

  test('idempotent sync (same payload twice)', async () => {
    const payload = {
      bundleVersion: 'e2e-idem',
      sessions: [
        {
          sessionId: 'e2e-offline-idem-' + Date.now(),
          mode: 'practice',
          status: 'submitted',
          submittedAt: new Date().toISOString(),
          totalQuestions: 1,
          correct: 1,
          scorePercentage: 100,
        },
      ],
    };

    const first = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', TEST_ANON)
      .send(payload);
    expect(first.status).toBe(200);

    const firstCount = first.body.data.sessions;

    const second = await request(app)
      .post('/api/offline/sync')
      .set('X-Anonymous-Id', TEST_ANON)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.sessions).toBe(firstCount);
  });
});

describeIfDb('E2E — public subject + topic creation', () => {
  test('visitor creates a subject, then a topic on it, then lists it', async () => {
    const sname = 'E2E Public Subject ' + Date.now();
    const subj = await request(app)
      .post('/api/subjects')
      .send({ name: sname, category: 'basic-sciences' });
    expect(subj.status).toBe(201);
    const subjSlug = subj.body.data.slug;

    const tname = 'E2E Public Topic ' + Date.now();
    const topic = await request(app)
      .post('/api/topics')
      .send({ name: tname, subject: subjSlug });
    expect(topic.status).toBe(201);

    // Public list now contains the new subject
    const list = await request(app).get('/api/subjects');
    expect(list.status).toBe(200);
    const found = list.body.data.find((s) => s.slug === subjSlug);
    expect(found).toBeDefined();
    expect(found.topicCount).toBeGreaterThanOrEqual(1);

    // Cleanup
    if (topic.body.data && topic.body.data._id) {
      await Topic.deleteMany({ _id: topic.body.data._id });
    }
    if (subj.body.data && subj.body.data._id) {
      await Subject.deleteMany({ _id: subj.body.data._id });
    }
  });
});
