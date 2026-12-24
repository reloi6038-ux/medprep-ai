/**
 * services/examService.js
 * ---------------------------------------------------------------------------
 * Exam session lifecycle:
 *   - createSession        → picks random questions, sets endsAt for exam mode
 *   - getSessionState      → returns state (auto-finalizes if past endsAt)
 *   - saveAnswer           → autosave via PUT (rejects after endsAt)
 *   - submitSession        → finalize + score
 *   - getResults           → formatted results for one submitted session
 *   - listHistory          → paginated list of a user's past sessions
 *   - getMistakes          → cross-session mistake review
 *
 * Anonymous scoping: every function that lists sessions takes an
 * `anonymousId`. When it is provided, results are scoped to it. When it
 * is null, only "orphan" sessions (created without an ID) are returned.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const ExamSession = require('../models/ExamSession');
const Question = require('../models/Question');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { calculateScore } = require('./scoringService');

const MAX_QUESTIONS = 200;
const MIN_QUESTIONS = 1;
const HISTORY_DEFAULT_LIMIT = 20;
const HISTORY_MAX_LIMIT = 100;
const MISTAKES_DEFAULT_LIMIT = 50;
const MISTAKES_MAX_LIMIT = 200;

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function toAnswerSafe(q) {
  return {
    _id: q._id,
    stem: q.stem,
    options: q.options,
    difficulty: q.difficulty,
    questionType: q.questionType,
    subject:
      q.subject && q.subject._id
        ? { _id: q.subject._id, name: q.subject.name, slug: q.subject.slug }
        : q.subject || null,
    topic:
      q.topic && q.topic._id
        ? { _id: q.topic._id, name: q.topic.name, slug: q.topic.slug }
        : q.topic || null,
    tags: q.tags,
    guideline: q.guideline || '',
  };
}

function buildSessionSummary(session) {
  const serverNow = new Date();
  const remainingMs = session.endsAt
    ? Math.max(0, new Date(session.endsAt).getTime() - serverNow.getTime())
    : null;

  return {
    _id: session._id,
    mode: session.mode,
    status: session.status,
    subject: session.subject
      ? { _id: session.subject._id, name: session.subject.name, slug: session.subject.slug }
      : null,
    difficulty: session.difficulty,
    questionType: session.questionType,
    totalQuestions: session.questions.length,
    durationMinutes: session.durationMinutes,
    startedAt: session.startedAt,
    endsAt: session.endsAt,
    submittedAt: session.submittedAt,
    autoSubmitted: session.autoSubmitted,
    serverNow: serverNow.toISOString(),
    remainingSeconds: remainingMs === null ? null : Math.ceil(remainingMs / 1000),
  };
}

function historyItemFromSession(session) {
  const results = session.results || {};
  return {
    _id: session._id,
    mode: session.mode,
    status: session.status,
    subject: session.subject
      ? { _id: session.subject._id, name: session.subject.name, slug: session.subject.slug }
      : null,
    startedAt: session.startedAt,
    submittedAt: session.submittedAt,
    durationMinutes: session.durationMinutes,
    autoSubmitted: session.autoSubmitted,
    totalQuestions: session.questions.length,
    correct: typeof results.correct === 'number' ? results.correct : 0,
    scorePercentage: typeof results.scorePercentage === 'number' ? results.scorePercentage : 0,
  };
}

async function createSession(input) {
  const {
    mode,
    subject,
    topic,
    difficulty = 'mixed',
    questionType = 'mixed',
    count = 10,
    durationMinutes,
    anonymousId = null,
    questionIds,
  } = input || {};

  if (!['practice', 'exam'].includes(mode)) {
    throw ApiError.badRequest('mode must be "practice" or "exam".', 'INVALID_MODE');
  }

  const allowedDifficulties = ['beginner', 'intermediate', 'advanced', 'mixed'];
  if (!allowedDifficulties.includes(difficulty)) {
    throw ApiError.badRequest('Invalid difficulty.', 'INVALID_DIFFICULTY');
  }

  const allowedTypes = ['mcq', 'clinical-case', 'surgical-scenario', 'mixed'];
  if (!allowedTypes.includes(questionType)) {
    throw ApiError.badRequest('Invalid questionType.', 'INVALID_QUESTION_TYPE');
  }

  const countNum = Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, parseInt(count, 10) || 10));

  let durationNum = null;
  if (mode === 'exam') {
    const parsed = parseInt(durationMinutes, 10);
    if (!parsed || parsed < 1) {
      throw ApiError.badRequest(
        'durationMinutes (>= 1) is required for exam mode.',
        'MISSING_DURATION'
      );
    }
    durationNum = Math.min(600, parsed);
  }

  const filter = { isActive: true };
  if (difficulty !== 'mixed') filter.difficulty = difficulty;
  if (questionType !== 'mixed') filter.questionType = questionType;

  let subjectDoc = null;
  if (subject) {
    if (isObjectId(subject)) {
      subjectDoc = await Subject.findById(subject).lean();
    } else {
      subjectDoc = await Subject.findOne({ slug: subject, isActive: true }).lean();
    }
    if (!subjectDoc) {
      throw ApiError.badRequest(`Unknown subject "${subject}".`, 'UNKNOWN_SUBJECT');
    }
    filter.subject = subjectDoc._id;
  }

  if (topic && subjectDoc) {
    const topicDoc = isObjectId(topic)
      ? await Topic.findById(topic).lean()
      : await Topic.findOne({ subject: subjectDoc._id, slug: topic, isActive: true }).lean();
    if (topicDoc) filter.topic = topicDoc._id;
  }

  let sampled;

  if (Array.isArray(questionIds) && questionIds.length > 0) {
    const validIds = questionIds.filter((id) => isObjectId(id));
    if (validIds.length === 0) {
      throw ApiError.badRequest('No valid question IDs provided.', 'INVALID_QUESTION_IDS');
    }
    sampled = await Question.find({ _id: { $in: validIds }, isActive: true })
      .select('_id')
      .lean();
    if (sampled.length === 0) {
      throw ApiError.badRequest('None of the provided question IDs exist.', 'NO_QUESTIONS');
    }
  } else {
    sampled = await Question.aggregate([
      { $match: filter },
      { $sample: { size: countNum } },
      { $project: { _id: 1 } },
    ]);
  }

  if (sampled.length === 0) {
    throw ApiError.badRequest(
      'No questions available matching the criteria. Generate or seed some first.',
      'NO_QUESTIONS'
    );
  }

  const questions = sampled.map((q, i) => ({ question: q._id, order: i }));
  const answers = sampled.map((q) => ({ question: q._id, selected: null, flagged: false }));

  const now = new Date();
  const endsAt = durationNum ? new Date(now.getTime() + durationNum * 60 * 1000) : null;

  const session = await ExamSession.create({
    anonymousId: anonymousId || null,
    mode,
    subject: subjectDoc ? subjectDoc._id : null,
    difficulty,
    questionType,
    questions,
    answers,
    durationMinutes: durationNum,
    startedAt: now,
    endsAt,
    status: 'in-progress',
    autoSubmitted: false,
  });

  const populated = await ExamSession.findById(session._id).populate('subject', 'name slug').lean();

  const fullQuestions = await Question.find({
    _id: { $in: populated.questions.map((item) => item.question) },
  })
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();

  const questionsById = new Map(fullQuestions.map((q) => [String(q._id), q]));

  const orderedQuestions = populated.questions
    .map((item) => questionsById.get(String(item.question)))
    .filter(Boolean)
    .map(toAnswerSafe);

  return {
    session: buildSessionSummary(populated),
    questions: orderedQuestions,
    answers: populated.answers.map((a) => ({
      questionId: a.question,
      selected: a.selected,
      flagged: a.flagged,
    })),
  };
}

async function finalizeSession(session, autoSubmit) {
  const questionIds = session.questions.map((item) => item.question);
  const fullQuestions = await Question.find({ _id: { $in: questionIds } })
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();
  const questionsById = new Map(fullQuestions.map((q) => [String(q._id), q]));

  const submittedAt = new Date();
  const isExpired =
    autoSubmit || (session.endsAt && submittedAt.getTime() >= new Date(session.endsAt).getTime());

  const results = calculateScore({
    session: { ...session.toObject(), submittedAt },
    questionsById,
  });

  session.status = isExpired ? 'expired' : 'submitted';
  session.autoSubmitted = Boolean(isExpired);
  session.submittedAt = submittedAt;
  session.results = results;

  await session.save();
  return session;
}

async function getSessionState({ sessionId }) {
  if (!isObjectId(sessionId)) throw ApiError.notFound('Session not found.');

  const session = await ExamSession.findById(sessionId).populate('subject', 'name slug');
  if (!session) throw ApiError.notFound('Session not found.');

  if (
    session.status === 'in-progress' &&
    session.endsAt &&
    new Date().getTime() >= new Date(session.endsAt).getTime()
  ) {
    await finalizeSession(session, true);
  }

  if (session.status === 'in-progress') {
    const fullQuestions = await Question.find({
      _id: { $in: session.questions.map((item) => item.question) },
    })
      .populate('subject', 'name slug')
      .populate('topic', 'name slug')
      .lean();
    const questionsById = new Map(fullQuestions.map((q) => [String(q._id), q]));

    return {
      session: buildSessionSummary(session),
      questions: session.questions
        .map((item) => questionsById.get(String(item.question)))
        .filter(Boolean)
        .map(toAnswerSafe),
      answers: session.answers.map((a) => ({
        questionId: a.question,
        selected: a.selected,
        flagged: a.flagged,
      })),
      results: null,
    };
  }

  return {
    session: buildSessionSummary(session),
    results: session.results,
  };
}

async function saveAnswer({ sessionId, questionId, selected, flagged }) {
  if (!isObjectId(sessionId) || !isObjectId(questionId)) {
    throw ApiError.badRequest('Invalid session or question id.', 'INVALID_ID');
  }

  const session = await ExamSession.findById(sessionId);
  if (!session) throw ApiError.notFound('Session not found.');

  if (session.status !== 'in-progress') {
    throw new ApiError(409, 'ALREADY_SUBMITTED', 'This session has already been submitted.');
  }

  if (session.endsAt && new Date().getTime() >= new Date(session.endsAt).getTime()) {
    await finalizeSession(session, true);
    throw new ApiError(
      409,
      'EXAM_EXPIRED',
      'Exam time has expired. Fetch results via GET /api/exams/:id.'
    );
  }

  const answer = session.answers.find((a) => String(a.question) === String(questionId));
  if (!answer) {
    throw ApiError.badRequest('Question is not part of this session.', 'INVALID_QUESTION');
  }

  if (selected !== undefined) {
    if (selected !== null && !['A', 'B', 'C', 'D'].includes(selected)) {
      throw ApiError.badRequest('selected must be A, B, C, D, or null.', 'INVALID_SELECTION');
    }
    answer.selected = selected;
    answer.answeredAt = new Date();
  }

  if (flagged !== undefined) answer.flagged = Boolean(flagged);

  await session.save();

  return {
    questionId,
    selected: answer.selected,
    flagged: answer.flagged,
    saved: true,
  };
}

async function submitSession({ sessionId }) {
  if (!isObjectId(sessionId)) throw ApiError.notFound('Session not found.');

  const session = await ExamSession.findById(sessionId).populate('subject', 'name slug');
  if (!session) throw ApiError.notFound('Session not found.');

  if (session.status !== 'in-progress') {
    throw new ApiError(409, 'ALREADY_SUBMITTED', 'This session has already been submitted.');
  }

  await finalizeSession(session, false);

  return {
    session: buildSessionSummary(session),
    results: session.results,
  };
}

// ---------------------------------------------------------------------------
// Phase 12 — results, history, mistakes
// ---------------------------------------------------------------------------

async function getResults({ sessionId }) {
  if (!isObjectId(sessionId)) throw ApiError.notFound('Session not found.');

  const session = await ExamSession.findById(sessionId).populate('subject', 'name slug').lean();
  if (!session) throw ApiError.notFound('Session not found.');

  if (session.status === 'in-progress') {
    throw new ApiError(
      409,
      'RESULTS_NOT_READY',
      'This session has not been submitted yet. Submit it first or fetch the session state.'
    );
  }

  const r = session.results || {};

  return {
    session: {
      _id: session._id,
      mode: session.mode,
      status: session.status,
      subject: session.subject
        ? { _id: session.subject._id, name: session.subject.name, slug: session.subject.slug }
        : null,
      difficulty: session.difficulty,
      questionType: session.questionType,
      startedAt: session.startedAt,
      submittedAt: session.submittedAt,
      durationMinutes: session.durationMinutes,
      autoSubmitted: session.autoSubmitted,
      totalQuestions: session.questions.length,
    },
    summary: {
      total: r.total || 0,
      correct: r.correct || 0,
      incorrect: r.incorrect || 0,
      unanswered: r.unanswered || 0,
      scorePercentage: r.scorePercentage || 0,
      timeUsedSeconds: r.timeUsedSeconds || 0,
    },
    byTopic: r.byTopic || [],
    recommendedTopics: r.recommendedTopics || [],
    questions: r.questionResults || [],
  };
}

async function listHistory({ anonymousId = null, page = 1, limit = HISTORY_DEFAULT_LIMIT } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(
    HISTORY_MAX_LIMIT,
    Math.max(1, parseInt(limit, 10) || HISTORY_DEFAULT_LIMIT)
  );
  const skip = (pageNum - 1) * limitNum;

  // Scope: exact anonymousId match. Sessions created without an ID have null.
  const filter = { anonymousId: anonymousId || null };

  const [items, total] = await Promise.all([
    ExamSession.find(filter)
      .select(
        '_id mode status subject startedAt submittedAt durationMinutes autoSubmitted questions results'
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('subject', 'name slug')
      .lean(),
    ExamSession.countDocuments(filter),
  ]);

  return {
    items: items.map(historyItemFromSession),
    meta: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  };
}

async function getMistakes({
  anonymousId = null,
  subject = null,
  topic = null,
  limit = MISTAKES_DEFAULT_LIMIT,
} = {}) {
  const limitNum = Math.min(
    MISTAKES_MAX_LIMIT,
    Math.max(1, parseInt(limit, 10) || MISTAKES_DEFAULT_LIMIT)
  );

  const matchStage = {
    status: { $in: ['submitted', 'expired'] },
    anonymousId: anonymousId || null,
  };

  const pipeline = [
    { $match: matchStage },
    { $unwind: '$results.questionResults' },
    { $match: { 'results.questionResults.correct': false } },
  ];

  if (subject) {
    pipeline.push({ $match: { 'results.questionResults.subject.slug': subject } });
  }
  if (topic) {
    pipeline.push({ $match: { 'results.questionResults.topic.slug': topic } });
  }

  pipeline.push({
    $group: {
      _id: '$results.questionResults.questionId',
      timesWrong: { $sum: 1 },
      lastAttemptedAt: { $max: '$submittedAt' },
      stem: { $last: '$results.questionResults.stem' },
      options: { $last: '$results.questionResults.options' },
      correctOption: { $last: '$results.questionResults.correctOption' },
      explanation: { $last: '$results.questionResults.explanation' },
      selected: { $last: '$results.questionResults.selected' },
      subject: { $last: '$results.questionResults.subject' },
      topic: { $last: '$results.questionResults.topic' },
      guideline: { $last: '$results.questionResults.guideline' },
    },
  });

  pipeline.push({
    $facet: {
      items: [{ $sort: { timesWrong: -1, lastAttemptedAt: -1 } }, { $limit: limitNum }],
      total: [{ $count: 'count' }],
      timesWrongTotal: [{ $group: { _id: null, sum: { $sum: '$timesWrong' } } }],
    },
  });

  const result = await ExamSession.aggregate(pipeline);
  const facet = result[0] || { items: [], total: [], timesWrongTotal: [] };

  const items = facet.items.map((item) => ({
    questionId: item._id,
    stem: item.stem,
    options: item.options,
    selected: item.selected,
    correctOption: item.correctOption,
    explanation: item.explanation,
    subject: item.subject || null,
    topic: item.topic || null,
    guideline: item.guideline || '',
    timesWrong: item.timesWrong,
    lastAttemptedAt: item.lastAttemptedAt,
  }));

  return {
    items,
    meta: {
      uniqueQuestions: facet.total[0] ? facet.total[0].count : 0,
      totalMistakes: facet.timesWrongTotal[0] ? facet.timesWrongTotal[0].sum : 0,
      returned: items.length,
      limit: limitNum,
      filters: { subject, topic },
    },
  };
}

// ---------------------------------------------------------------------------
// Phase 26.5 — resume banner support
// ---------------------------------------------------------------------------

/**
 * List in-progress sessions for the anonymousId, most recent first.
 * Only sessions from the last 30 days are returned.
 *
 * Each entry includes an `answeredCount` and a `state` field:
 *   - 'resumable' → practice mode, or exam mode with time remaining
 *   - 'expired'   → exam mode whose endsAt is in the past
 *                  (clicking the banner sends the user to /play which
 *                  auto-finalizes and shows results)
 */
async function listInProgress({ anonymousId = null, limit = 3 } = {}) {
  if (!anonymousId || typeof anonymousId !== 'string') return [];

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const sessions = await ExamSession.find({
    anonymousId,
    status: 'in-progress',
    startedAt: { $gte: thirtyDaysAgo },
  })
    .populate('subject', 'name slug')
    .sort({ startedAt: -1 })
    .limit(limit)
    .lean();

  const now = Date.now();

  return sessions.map((s) => {
    const answered = (s.answers || []).filter((a) => a.selected).length;
    const totalQuestions = (s.questions || []).length;
    const hasDeadline = Boolean(s.endsAt);
    const endsAtMs = hasDeadline ? new Date(s.endsAt).getTime() : null;
    const expired = hasDeadline && endsAtMs <= now;
    const remainingMs = hasDeadline ? Math.max(0, endsAtMs - now) : null;

    return {
      _id: s._id,
      mode: s.mode,
      subject: s.subject
        ? { _id: s.subject._id, name: s.subject.name, slug: s.subject.slug }
        : null,
      totalQuestions,
      answeredCount: answered,
      startedAt: s.startedAt,
      endsAt: s.endsAt,
      remainingSeconds: remainingMs === null ? null : Math.ceil(remainingMs / 1000),
      state: expired ? 'expired' : 'resumable',
    };
  });
}
module.exports = {
  createSession,
  getSessionState,
  saveAnswer,
  submitSession,
  getResults,
  listHistory,
  getMistakes,
  listInProgress,
};
