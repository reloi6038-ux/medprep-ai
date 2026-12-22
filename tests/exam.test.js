/**
 * tests/exam.test.js
 * ---------------------------------------------------------------------------
 * End-to-end tests for the exam session lifecycle (Phases 10-11).
 *
 * All test questions live in a dedicated topic `exam-test-topic` that is
 * created fresh in beforeAll and deleted in afterAll. This isolates the
 * tests from any seeded questions in heart-failure and prevents the
 * $sample aggregation from picking unexpected content.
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

const describeIfDb =
  env.mongoUri && !env.mongoUri.includes('your_mongodb_connection_string')
    ? describe
    : describe.skip;

const TEST_TOPIC_SLUG = 'exam-test-topic';

let subject = null;
let testTopic = null;
const testQuestionIds = [];
const testSessionIds = [];

function makeQuestion(i) {
  return {
    stem: `EXAM TEST Q${i}: Which is correct for question ${i}?`,
    options: [
      { label: 'A', text: `Option A for ${i}` },
      { label: 'B', text: `Option B for ${i}` },
      { label: 'C', text: `Option C for ${i}` },
      { label: 'D', text: `Option D for ${i}` },
    ],
    correctOption: 'A',
    explanation: `This is the explanation for question ${i}. Correct is A.`,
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
      name: 'Exam Test Topic',
      slug: TEST_TOPIC_SLUG,
      subject: subjectId,
      order: 999,
      isActive: true,
    });
  }
  // Wipe any leftover questions from previous crashed runs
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

  for (let i = 0; i < 6; i += 1) {
    const doc = await Question.create({
      ...makeQuestion(i),
      subject: subject._id,
      topic: testTopic._id,
    });
    testQuestionIds.push(doc._id);
  }
}, 60000);

afterAll(async () => {
  if (testSessionIds.length) {
    await ExamSession.deleteMany({ _id: { $in: testSessionIds } });
  }
  if (testQuestionIds.length) {
    await Question.deleteMany({ _id: { $in: testQuestionIds } });
  }
  await ExamSession.deleteMany({});
  if (testTopic) {
    await Topic.deleteOne({ _id: testTopic._id });
  }
  await disconnectDatabase();
}, 30000);

describeIfDb('Exam session lifecycle (Phases 10-11)', () => {
  test('createSession (exam mode) returns answer-safe questions and endsAt', async () => {
    const res = await request(app).post('/api/exams').send({
      mode: 'exam',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      difficulty: 'intermediate',
      questionType: 'mcq',
      count: 5,
      durationMinutes: 30,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const { session, questions, answers } = res.body.data;
    testSessionIds.push(session._id);

    expect(session.mode).toBe('exam');
    expect(session.status).toBe('in-progress');
    expect(session.endsAt).toBeTruthy();
    expect(session.remainingSeconds).toBeGreaterThan(0);
    expect(session.remainingSeconds).toBeLessThanOrEqual(30 * 60);

    expect(questions.length).toBe(5);
    expect(questions[0].correctOption).toBeUndefined();
    expect(questions[0].explanation).toBeUndefined();
    expect(questions[0].stem).toMatch(/^EXAM TEST Q/);
    expect(questions[0].options.length).toBe(4);

    expect(answers.length).toBe(5);
    expect(answers[0].selected).toBeNull();
  });

  test('createSession (practice mode) has no endsAt', async () => {
    const res = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 4,
    });

    expect(res.status).toBe(201);
    const { session } = res.body.data;
    testSessionIds.push(session._id);

    expect(session.mode).toBe('practice');
    expect(session.endsAt).toBeNull();
    expect(session.remainingSeconds).toBeNull();
  });

  test('createSession rejects exam mode without durationMinutes', async () => {
    const res = await request(app).post('/api/exams').send({
      mode: 'exam',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 3,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('PUT /answer saves an answer and GET reflects it', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 3,
    });
    const sessionId = create.body.data.session._id;
    const firstQ = create.body.data.questions[0]._id;
    testSessionIds.push(sessionId);

    const put = await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: firstQ, selected: 'A', flagged: true });

    expect(put.status).toBe(200);
    expect(put.body.data.saved).toBe(true);
    expect(put.body.data.selected).toBe('A');
    expect(put.body.data.flagged).toBe(true);

    const get = await request(app).get(`/api/exams/${sessionId}`);
    expect(get.status).toBe(200);
    const saved = get.body.data.answers.find((a) => String(a.questionId) === String(firstQ));
    expect(saved.selected).toBe('A');
    expect(saved.flagged).toBe(true);
  });

  test('submit (practice) scores answers correctly', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 3,
    });
    const sessionId = create.body.data.session._id;
    const questions = create.body.data.questions;
    testSessionIds.push(sessionId);

    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[0]._id, selected: 'A' });
    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[1]._id, selected: 'A' });

    const submit = await request(app).post(`/api/exams/${sessionId}/submit`);

    expect(submit.status).toBe(200);
    const { results, session } = submit.body.data;

    expect(session.status).toBe('submitted');
    expect(session.autoSubmitted).toBe(false);
    expect(results.total).toBe(3);
    expect(results.correct).toBe(2);
    expect(results.unanswered).toBe(1);
    expect(results.incorrect).toBe(0);
    expect(results.scorePercentage).toBeCloseTo(66.67, 1);
    expect(results.questionResults.length).toBe(3);
    expect(results.questionResults[0].correct).toBe(true);
    expect(results.questionResults[0].explanation).toBeTruthy();
  });

  test('double submit is rejected with 409', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 2,
    });
    const sessionId = create.body.data.session._id;
    testSessionIds.push(sessionId);

    const first = await request(app).post(`/api/exams/${sessionId}/submit`);
    expect(first.status).toBe(200);

    const second = await request(app).post(`/api/exams/${sessionId}/submit`);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_SUBMITTED');
  });

  test('PUT after submit is rejected with 409', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 2,
    });
    const sessionId = create.body.data.session._id;
    const qid = create.body.data.questions[0]._id;
    testSessionIds.push(sessionId);

    await request(app).post(`/api/exams/${sessionId}/submit`);

    const put = await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: qid, selected: 'B' });

    expect(put.status).toBe(409);
    expect(put.body.error.code).toBe('ALREADY_SUBMITTED');
  });

  test('GET auto-submits when the deadline has passed', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'exam',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 3,
      durationMinutes: 1,
    });
    const sessionId = create.body.data.session._id;
    const questions = create.body.data.questions;
    testSessionIds.push(sessionId);

    await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: questions[0]._id, selected: 'A' });

    await ExamSession.updateOne(
      { _id: sessionId },
      { $set: { endsAt: new Date(Date.now() - 10_000) } }
    );

    const get = await request(app).get(`/api/exams/${sessionId}`);
    expect(get.status).toBe(200);
    expect(get.body.data.session.status).toBe('expired');
    expect(get.body.data.session.autoSubmitted).toBe(true);
    expect(get.body.data.results).toBeTruthy();
    expect(get.body.data.results.total).toBe(3);
    expect(get.body.data.results.correct).toBe(1);
  });

  test('PUT after deadline auto-finalizes and returns 409 EXAM_EXPIRED', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'exam',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 2,
      durationMinutes: 1,
    });
    const sessionId = create.body.data.session._id;
    const qid = create.body.data.questions[0]._id;
    testSessionIds.push(sessionId);

    await ExamSession.updateOne(
      { _id: sessionId },
      { $set: { endsAt: new Date(Date.now() - 5_000) } }
    );

    const put = await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: qid, selected: 'A' });

    expect(put.status).toBe(409);
    expect(put.body.error.code).toBe('EXAM_EXPIRED');

    const session = await ExamSession.findById(sessionId).lean();
    expect(session.status).toBe('expired');
    expect(session.autoSubmitted).toBe(true);
  });

  test('GET returns 404 for unknown session id', async () => {
    const res = await request(app).get('/api/exams/aaaaaaaaaaaaaaaaaaaaaaaa');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('PUT rejects a question that is not part of the session', async () => {
    const create = await request(app).post('/api/exams').send({
      mode: 'practice',
      subject: 'cardiology',
      topic: TEST_TOPIC_SLUG,
      count: 2,
    });
    const sessionId = create.body.data.session._id;
    testSessionIds.push(sessionId);

    const foreign = await Question.create({
      ...makeQuestion('FOREIGN'),
      subject: subject._id,
      topic: testTopic._id,
    });
    testQuestionIds.push(foreign._id);

    const put = await request(app)
      .put(`/api/exams/${sessionId}/answer`)
      .send({ questionId: String(foreign._id), selected: 'A' });

    expect(put.status).toBe(400);
    expect(put.body.error.code).toBe('INVALID_QUESTION');
  });
});
