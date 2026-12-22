/**
 * models/ExamConfig.js
 * ---------------------------------------------------------------------------
 * Named exam preset (e.g. "Cardiology 50 Qs — 60 min"). Users save presets
 * locally in IndexedDB (Phase 14), but admin-defined defaults live here so
 * the frontend can offer curated presets on first load.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const examConfigSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, unique: true },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    topics: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Topic' }],
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'mixed'],
      default: 'mixed',
    },
    questionCount: { type: Number, required: true, min: 1, max: 300 },
    durationMinutes: { type: Number, required: true, min: 1, max: 600 },
    mode: { type: String, enum: ['practice', 'exam'], default: 'exam' },
    shuffleQuestions: { type: Boolean, default: true },
    description: { type: String, default: '', maxlength: 500 },
    isDefault: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ExamConfig', examConfigSchema);
