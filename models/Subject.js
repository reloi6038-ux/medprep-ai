/**
 * models/Subject.js
 * ---------------------------------------------------------------------------
 * Top-level medical / surgical subject (e.g. Anatomy, Cardiology, General
 * Surgery). Belongs to one of four categories from the project plan.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const CATEGORIES = [
  'basic-sciences',
  'clinical-medicine',
  'surgical-sciences',
  'other-disciplines',
];

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    category: { type: String, required: true, enum: CATEGORIES, index: true },
    description: { type: String, default: '', maxlength: 1000 },
    icon: { type: String, default: 'stethoscope' },
    color: { type: String, default: '#0E7490' },
    order: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

subjectSchema.index({ category: 1, order: 1 });
subjectSchema.index({ isActive: 1, category: 1, order: 1 });

subjectSchema.statics.CATEGORIES = CATEGORIES;

module.exports = mongoose.model('Subject', subjectSchema);
