/**
 * services/flashcardService.js
 * ---------------------------------------------------------------------------
 * Read-only operations for flashcards: list, get by id, random sample.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Flashcard = require('../models/Flashcard');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const RANDOM_DEFAULT_COUNT = 20;
const RANDOM_MAX_COUNT = 100;

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

async function resolveSubjectFilter(subject) {
  if (!subject) return null;
  if (isObjectId(subject)) return subject;
  const doc = await Subject.findOne({ slug: subject, isActive: true }).lean();
  return doc ? doc._id : new mongoose.Types.ObjectId();
}

async function resolveTopicFilter(topic, subjectFilter) {
  if (!topic) return null;
  if (isObjectId(topic)) return topic;
  const query = { slug: topic, isActive: true };
  if (subjectFilter) query.subject = subjectFilter;
  const doc = await Topic.findOne(query).lean();
  return doc ? doc._id : new mongoose.Types.ObjectId();
}

async function listFlashcards({
  subject,
  topic,
  difficulty,
  page = 1,
  limit = DEFAULT_LIMIT,
} = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(MAX_LIMIT, Math.max(1, parseInt(limit, 10) || DEFAULT_LIMIT));
  const skip = (pageNum - 1) * limitNum;

  const filter = { isActive: true };
  if (difficulty && difficulty !== 'mixed') filter.difficulty = difficulty;

  const subjectFilter = await resolveSubjectFilter(subject);
  if (subjectFilter) filter.subject = subjectFilter;

  const topicFilter = await resolveTopicFilter(topic, subjectFilter);
  if (topicFilter) filter.topic = topicFilter;

  const [items, total] = await Promise.all([
    Flashcard.find(filter)
      .populate('subject', 'name slug')
      .populate('topic', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Flashcard.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  };
}

async function getFlashcard(id) {
  if (!isObjectId(id)) throw ApiError.notFound('Flashcard not found.');
  const card = await Flashcard.findById(id)
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();
  if (!card) throw ApiError.notFound('Flashcard not found.');
  return card;
}

async function getRandomFlashcards({
  subject,
  topic,
  difficulty,
  count = RANDOM_DEFAULT_COUNT,
} = {}) {
  const countNum = Math.min(
    RANDOM_MAX_COUNT,
    Math.max(1, parseInt(count, 10) || RANDOM_DEFAULT_COUNT)
  );

  const filter = { isActive: true };
  if (difficulty && difficulty !== 'mixed') filter.difficulty = difficulty;

  const subjectFilter = await resolveSubjectFilter(subject);
  if (subjectFilter) filter.subject = subjectFilter;

  const topicFilter = await resolveTopicFilter(topic, subjectFilter);
  if (topicFilter) filter.topic = topicFilter;

  const sampled = await Flashcard.aggregate([
    { $match: filter },
    { $sample: { size: countNum } },
    { $project: { _id: 1 } },
  ]);

  if (sampled.length === 0) {
    return { items: [], meta: { requested: countNum, returned: 0 } };
  }

  const ids = sampled.map((item) => item._id);
  const docs = await Flashcard.find({ _id: { $in: ids } })
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();

  // Preserve the random sample order
  const order = new Map(ids.map((id, i) => [String(id), i]));
  docs.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));

  return {
    items: docs,
    meta: { requested: countNum, returned: docs.length },
  };
}

module.exports = { listFlashcards, getFlashcard, getRandomFlashcards };
