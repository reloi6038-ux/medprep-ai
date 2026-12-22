/**
 * utils/questionQuery.js
 * ---------------------------------------------------------------------------
 * Builds Mongo filters from validated query parameters. Centralised here so
 * listQuestions, countByFilter, and statsBySubject all use identical filter
 * logic.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');

/**
 * @param {object} q — validated query object
 * @returns {Promise<object>} — Mongoose filter
 */
async function buildQuestionFilter(q = {}) {
  const filter = { isActive: true };

  if (q.difficulty) filter.difficulty = q.difficulty;
  if (q.questionType) filter.questionType = q.questionType;
  if (q.source) filter.source = q.source;
  if (q.verified !== undefined) filter.verified = q.verified;
  if (Array.isArray(q.tags) && q.tags.length) filter.tags = { $in: q.tags };

  if (q.subject) {
    // Accept either ObjectId or slug
    if (mongoose.Types.ObjectId.isValid(q.subject)) {
      filter.subject = q.subject;
    } else {
      const subject = await Subject.findOne({ slug: q.subject, isActive: true }).lean();
      if (!subject) {
        // Force empty result by using an impossible id
        filter.subject = new mongoose.Types.ObjectId();
      } else {
        filter.subject = subject._id;
      }
    }
  }

  if (q.topic) {
    if (mongoose.Types.ObjectId.isValid(q.topic)) {
      filter.topic = q.topic;
    } else {
      const topicQuery = { slug: q.topic, isActive: true };
      if (filter.subject) topicQuery.subject = filter.subject;
      const topic = await Topic.findOne(topicQuery).lean();
      if (!topic) {
        filter.topic = new mongoose.Types.ObjectId();
      } else {
        filter.topic = topic._id;
      }
    }
  }

  return filter;
}

module.exports = { buildQuestionFilter };
