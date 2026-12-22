/**
 * controllers/topicController.js
 * ---------------------------------------------------------------------------
 * Read (public) + admin write for topics.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Topic = require('../models/Topic');
const Subject = require('../models/Subject');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');

const MAX_LIMIT = 200;

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

async function resolveSubject(ref) {
  if (!ref) return null;
  if (mongoose.Types.ObjectId.isValid(ref)) {
    return Subject.findById(ref).lean();
  }
  return Subject.findOne({ slug: String(ref).toLowerCase(), isActive: true }).lean();
}

// ---------- Public reads ----------

const listTopics = asyncHandler(async (req, res) => {
  const includeInactive =
    req.query.includeInactive === '1' || req.query.includeInactive === 'true';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const filter = includeInactive ? {} : { isActive: true };

  if (req.query.subject) {
    const subjectDoc = await resolveSubject(req.query.subject);
    if (subjectDoc) {
      filter.subject = subjectDoc._id;
    } else {
      filter.subject = new mongoose.Types.ObjectId();
    }
  }

  const [items, total] = await Promise.all([
    Topic.find(filter)
      .populate('subject', 'name slug category')
      .sort({ subject: 1, order: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Topic.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

const getTopic = asyncHandler(async (req, res) => {
  const subject = await Subject.findOne({
    slug: req.params.subjectSlug,
    isActive: true,
  }).lean();
  if (!subject) throw ApiError.notFound(`Subject "${req.params.subjectSlug}" not found.`);

  const topic = await Topic.findOne({
    subject: subject._id,
    slug: req.params.topicSlug,
    isActive: true,
  })
    .populate('subject', 'name slug category')
    .lean();

  if (!topic) throw ApiError.notFound(`Topic "${req.params.topicSlug}" not found.`);

  res.json({ success: true, data: topic });
});

// ---------- Admin writes ----------

const createTopic = asyncHandler(async (req, res) => {
  const { name, slug, subject, description, order, isActive } = req.body;

  const cleanName = String(name || '').trim();
  const subjectDoc = await resolveSubject(subject);
  if (!subjectDoc) {
    throw ApiError.badRequest(`Unknown subject "${subject}".`, 'UNKNOWN_SUBJECT');
  }

  const finalSlug =
    slug && String(slug).trim() ? String(slug).toLowerCase().trim() : slugify(cleanName);

  if (!finalSlug) {
    throw ApiError.badRequest('Could not derive a slug from the name.', 'INVALID_SLUG');
  }

  const dup = await Topic.findOne({ subject: subjectDoc._id, slug: finalSlug }).lean();
  if (dup) {
    throw ApiError.badRequest(
      `Topic with slug "${finalSlug}" already exists in this subject.`,
      'TOPIC_EXISTS'
    );
  }

  const doc = await Topic.create({
    name: cleanName,
    slug: finalSlug,
    subject: subjectDoc._id,
    description: description || '',
    order: typeof order === 'number' ? order : 0,
    isActive: isActive !== false,
  });

  const populated = await Topic.findById(doc._id)
    .populate('subject', 'name slug category')
    .lean();

  res.status(201).json({ success: true, data: populated });
});

const updateTopic = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw ApiError.badRequest('Invalid topic id.', 'INVALID_ID');
  }

  const doc = await Topic.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Topic not found.');

  const updates = req.body || {};

  if (updates.name !== undefined) doc.name = String(updates.name).trim();

  if (updates.slug !== undefined && String(updates.slug).trim()) {
    const nextSlug = String(updates.slug).toLowerCase().trim();
    if (nextSlug !== doc.slug) {
      const dup = await Topic.findOne({
        subject: doc.subject,
        slug: nextSlug,
        _id: { $ne: doc._id },
      }).lean();
      if (dup) {
        throw ApiError.badRequest(
          `Topic with slug "${nextSlug}" already exists in this subject.`,
          'SLUG_EXISTS'
        );
      }
      doc.slug = nextSlug;
    }
  }

  if (updates.description !== undefined) doc.description = updates.description;
  if (updates.order !== undefined) doc.order = updates.order;
  if (updates.isActive !== undefined) doc.isActive = updates.isActive;

  await doc.save();

  const populated = await Topic.findById(doc._id)
    .populate('subject', 'name slug category')
    .lean();

  res.json({ success: true, data: populated });
});

const deleteTopic = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw ApiError.badRequest('Invalid topic id.', 'INVALID_ID');
  }

  const doc = await Topic.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Topic not found.');

  doc.isActive = false;
  await doc.save();

  res.json({ success: true, data: { _id: doc._id, isActive: false } });
});

module.exports = {
  listTopics,
  getTopic,
  createTopic,
  updateTopic,
  deleteTopic,
};
