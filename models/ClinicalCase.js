/**
 * models/ClinicalCase.js
 * ---------------------------------------------------------------------------
 * A clinical scenario (patient vignette) that can have multiple questions
 * attached to it. Reused across practice sessions.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const clinicalCaseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    vignette: { type: String, required: true, trim: true, maxlength: 5000 },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      index: true,
    },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
      index: true,
    },
    questions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Question' }],
    teachingPoints: { type: [String], default: [] },
    source: { type: String, enum: ['manual', 'ai', 'community'], default: 'manual' },
    verified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

clinicalCaseSchema.index({ subject: 1, difficulty: 1, isActive: 1 });

module.exports = mongoose.model('ClinicalCase', clinicalCaseSchema);
