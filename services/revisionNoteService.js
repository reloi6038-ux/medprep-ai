/**
 * services/revisionNoteService.js
 * ---------------------------------------------------------------------------
 * Read-only operations for revision notes.
 * Write operations happen only via the AI generation endpoint (Phase 13).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const RevisionNote = require('../models/RevisionNote');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

async function listNotes({ subject, topic, page = 1, limit = DEFAULT_LIMIT } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(MAX_LIMIT, Math.max(1, parseInt(limit, 10) || DEFAULT_LIMIT));
  const skip = (pageNum - 1) * limitNum;

  const filter = { isActive: true };

  if (subject) {
    if (isObjectId(subject)) {
      filter.subject = subject;
    } else {
      const subjectDoc = await Subject.findOne({ slug: subject, isActive: true }).lean();
      filter.subject = subjectDoc ? subjectDoc._id : new mongoose.Types.ObjectId();
    }
  }

  if (topic) {
    if (isObjectId(topic)) {
      filter.topic = topic;
    } else {
      const topicQuery = { slug: topic, isActive: true };
      if (filter.subject) topicQuery.subject = filter.subject;
      const topicDoc = await Topic.findOne(topicQuery).lean();
      filter.topic = topicDoc ? topicDoc._id : new mongoose.Types.ObjectId();
    }
  }

  const [items, total] = await Promise.all([
    RevisionNote.find(filter)
      .select('-content') // skip heavy content in list view
      .populate('subject', 'name slug')
      .populate('topic', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    RevisionNote.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  };
}

async function getNote({ idOrSlug }) {
  if (!idOrSlug) throw ApiError.notFound('Note not found.');

  const query = isObjectId(idOrSlug)
    ? { _id: idOrSlug, isActive: true }
    : { slug: String(idOrSlug).toLowerCase(), isActive: true };

  const note = await RevisionNote.findOne(query)
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .lean();

  if (!note) throw ApiError.notFound('Revision note not found.');
  return note;
}

module.exports = { listNotes, getNote };
