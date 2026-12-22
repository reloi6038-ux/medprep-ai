/**
 * controllers/questionController.js
 * ---------------------------------------------------------------------------
 * CRUD + random + stats endpoints for the question bank.
 *
 * Write endpoints (POST/PUT/DELETE) require X-Admin-Key matching env.adminKey.
 * ---------------------------------------------------------------------------
 */

const Question = require('../models/Question');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { buildQuestionFilter } = require('../utils/questionQuery');

const MAX_LIMIT = 200;

/**
 * GET /api/questions
 */
const listQuestions = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = await buildQuestionFilter(req.query);

  const [items, total] = await Promise.all([
    Question.find(filter)
      .populate('subject', 'name slug')
      .populate('topic', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Question.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

/**
 * GET /api/questions/random?count=10&subject=cardiology&topic=heart-failure&difficulty=intermediate
 * Returns questions WITHOUT correctOption / explanation — client must submit answers to /api/exams/submit (Phase 12).
 */
const getRandomQuestions = asyncHandler(async (req, res) => {
  const count = Math.min(50, Math.max(1, parseInt(req.query.count, 10) || 10));
  const filter = await buildQuestionFilter(req.query);

  const docs = await Question.aggregate([
    { $match: filter },
    { $sample: { size: count } },
    {
      $project: {
        stem: 1,
        options: 1,
        difficulty: 1,
        questionType: 1,
        subject: 1,
        topic: 1,
        tags: 1,
        // correctOption and explanation deliberately excluded
      },
    },
  ]);

  res.json({
    success: true,
    data: docs,
    meta: { requested: count, returned: docs.length },
  });
});

/**
 * GET /api/questions/:id
 */
const getQuestion = asyncHandler(async (req, res) => {
  const q = await Question.findById(req.params.id)
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();
  if (!q) throw ApiError.notFound('Question not found.');
  res.json({ success: true, data: q });
});

/**
 * POST /api/questions (admin)
 */
const createQuestion = asyncHandler(async (req, res) => {
  const { subject, topic, ...rest } = req.body;

  // Resolve subject/topic by slug if not ObjectId
  const resolved = await resolveRefs(subject, topic);
  if (!resolved.subject)
    throw ApiError.badRequest(`Unknown subject: ${subject}`, 'UNKNOWN_SUBJECT');
  if (!resolved.topic) throw ApiError.badRequest(`Unknown topic: ${topic}`, 'UNKNOWN_TOPIC');

  const doc = new Question({
    ...rest,
    subject: resolved.subject._id,
    topic: resolved.topic._id,
    source: rest.source || 'manual',
  });

  const err = doc.validateSync();
  if (err) {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join('; ');
    throw ApiError.badRequest(message, 'VALIDATION_ERROR');
  }

  await doc.save();
  res.status(201).json({ success: true, data: doc.toObject() });
});

/**
 * PUT /api/questions/:id (admin)
 */
const updateQuestion = asyncHandler(async (req, res) => {
  const doc = await Question.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Question not found.');

  const { subject, topic, ...rest } = req.body;

  if (subject !== undefined || topic !== undefined) {
    const resolved = await resolveRefs(subject || doc.subject, topic || doc.topic);
    if (subject !== undefined && !resolved.subject) {
      throw ApiError.badRequest(`Unknown subject: ${subject}`, 'UNKNOWN_SUBJECT');
    }
    if (topic !== undefined && !resolved.topic) {
      throw ApiError.badRequest(`Unknown topic: ${topic}`, 'UNKNOWN_TOPIC');
    }
    if (resolved.subject) doc.subject = resolved.subject._id;
    if (resolved.topic) doc.topic = resolved.topic._id;
  }

  Object.assign(doc, rest);
  // Clear duplicateHash so it gets recomputed on next save
  doc.duplicateHash = undefined;

  const err = doc.validateSync();
  if (err) {
    const message = Object.values(err.errors)
      .map((e) => e.message)
      .join('; ');
    throw ApiError.badRequest(message, 'VALIDATION_ERROR');
  }

  await doc.save();
  res.json({ success: true, data: doc.toObject() });
});

/**
 * DELETE /api/questions/:id (admin) — soft delete
 */
const deleteQuestion = asyncHandler(async (req, res) => {
  const doc = await Question.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  ).lean();
  if (!doc) throw ApiError.notFound('Question not found.');
  res.json({ success: true, data: { _id: doc._id, isActive: doc.isActive } });
});

/**
 * GET /api/questions/stats
 */
const questionStats = asyncHandler(async (_req, res) => {
  const [total, byDifficulty, bySubject] = await Promise.all([
    Question.countDocuments({ isActive: true }),
    Question.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$difficulty', count: { $sum: 1 } } },
    ]),
    Question.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$subject', count: { $sum: 1 } } },
      {
        $lookup: {
          from: 'subjects',
          localField: '_id',
          foreignField: '_id',
          as: 'subject',
        },
      },
      { $unwind: { path: '$subject', preserveNullAndEmptyArrays: true } },
      {
        $project: { _id: 0, subjectSlug: '$subject.slug', subjectName: '$subject.name', count: 1 },
      },
      { $sort: { count: -1 } },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      total,
      byDifficulty: Object.fromEntries(byDifficulty.map((d) => [d._id, d.count])),
      bySubject,
    },
  });
});

// ---------- helpers ----------

async function resolveRefs(subject, topic) {
  let subjectDoc = null;
  let topicDoc = null;

  if (subject) {
    if (typeof subject === 'object' && subject._id) {
      subjectDoc = { _id: subject._id };
    } else if (Subject.db.base.Types.ObjectId.isValid(subject)) {
      subjectDoc = await Subject.findById(subject).lean();
    } else {
      subjectDoc = await Subject.findOne({ slug: subject, isActive: true }).lean();
    }
  }

  if (topic) {
    if (typeof topic === 'object' && topic._id) {
      topicDoc = { _id: topic._id };
    } else if (Subject.db.base.Types.ObjectId.isValid(topic)) {
      topicDoc = await Topic.findById(topic).lean();
    } else {
      const query = { slug: topic, isActive: true };
      if (subjectDoc) query.subject = subjectDoc._id;
      topicDoc = await Topic.findOne(query).lean();
    }
  }

  return { subject: subjectDoc, topic: topicDoc };
}

module.exports = {
  listQuestions,
  getRandomQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  questionStats,
};
