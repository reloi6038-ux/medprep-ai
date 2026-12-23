/**
 * controllers/subjectController.js
 * ---------------------------------------------------------------------------
 * Read (public) + admin write (X-Admin-Key) for subjects.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// ---------- Public reads ----------

const listSubjects = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === '1' || req.query.includeInactive === 'true';
  const filter = includeInactive ? {} : { isActive: true };
  if (req.query.category) filter.category = req.query.category;

  const subjects = await Subject.find(filter).sort({ category: 1, order: 1 }).lean();

  const counts = await Topic.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$subject', count: { $sum: 1 } } },
  ]);
  const countsBySubject = new Map(counts.map((c) => [String(c._id), c.count]));

  const data = subjects.map((s) => ({
    ...s,
    topicCount: countsBySubject.get(String(s._id)) || 0,
  }));

  res.json({ success: true, data });
});

const getSubjectBySlug = asyncHandler(async (req, res) => {
  const subject = await Subject.findOne({ slug: req.params.slug, isActive: true }).lean();
  if (!subject) throw ApiError.notFound(`Subject "${req.params.slug}" not found.`);

  const topics = await Topic.find({ subject: subject._id, isActive: true })
    .sort({ order: 1 })
    .lean();

  res.json({ success: true, data: { ...subject, topics } });
});

const listTopicsBySubject = asyncHandler(async (req, res) => {
  const subject = await Subject.findOne({ slug: req.params.slug, isActive: true }).lean();
  if (!subject) throw ApiError.notFound(`Subject "${req.params.slug}" not found.`);

  const topics = await Topic.find({ subject: subject._id, isActive: true })
    .sort({ order: 1 })
    .lean();

  res.json({ success: true, data: topics });
});

// ---------- Admin writes ----------

const createSubject = asyncHandler(async (req, res) => {
  const { name, slug, category, description, icon, color, order, isActive } = req.body;

  const cleanName = String(name || '').trim();
  const finalSlug =
    slug && String(slug).trim() ? String(slug).toLowerCase().trim() : slugify(cleanName);

  if (!finalSlug) {
    throw ApiError.badRequest('Could not derive a slug from the name.', 'INVALID_SLUG');
  }

  const dup = await Subject.findOne({
    $or: [{ slug: finalSlug }, { name: cleanName }],
  }).lean();

  if (dup) {
    throw ApiError.badRequest(
      dup.slug === finalSlug
        ? `Slug "${finalSlug}" is already in use.`
        : `A subject named "${cleanName}" already exists.`,
      'SUBJECT_EXISTS'
    );
  }

  const doc = await Subject.create({
    name: cleanName,
    slug: finalSlug,
    category,
    description: description || '',
    icon: icon || 'stethoscope',
    color: color || '#0E7490',
    order: typeof order === 'number' ? order : 0,
    isActive: isActive !== false,
  });

  res.status(201).json({ success: true, data: doc.toObject() });
});

const updateSubject = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw ApiError.badRequest('Invalid subject id.', 'INVALID_ID');
  }

  const doc = await Subject.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Subject not found.');

  const updates = req.body || {};

  if (updates.name !== undefined) doc.name = String(updates.name).trim();

  if (updates.slug !== undefined && String(updates.slug).trim()) {
    const nextSlug = String(updates.slug).toLowerCase().trim();
    if (nextSlug !== doc.slug) {
      const dup = await Subject.findOne({
        slug: nextSlug,
        _id: { $ne: doc._id },
      }).lean();
      if (dup) {
        throw ApiError.badRequest(`Slug "${nextSlug}" is already in use.`, 'SLUG_EXISTS');
      }
      doc.slug = nextSlug;
    }
  }

  if (updates.category !== undefined) doc.category = updates.category;
  if (updates.description !== undefined) doc.description = updates.description;
  if (updates.icon !== undefined) doc.icon = updates.icon;
  if (updates.color !== undefined) doc.color = updates.color;
  if (updates.order !== undefined) doc.order = updates.order;
  if (updates.isActive !== undefined) doc.isActive = updates.isActive;

  await doc.save();
  res.json({ success: true, data: doc.toObject() });
});

const deleteSubject = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw ApiError.badRequest('Invalid subject id.', 'INVALID_ID');
  }

  const doc = await Subject.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Subject not found.');

  doc.isActive = false;
  await doc.save();

  res.json({ success: true, data: { _id: doc._id, isActive: false } });
});

module.exports = {
  listSubjects,
  getSubjectBySlug,
  listTopicsBySubject,
  createSubject,
  updateSubject,
  deleteSubject,
};
