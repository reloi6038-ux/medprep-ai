/**
 * models/Question.js
 * ---------------------------------------------------------------------------
 * Medical / surgical MCQ with four options (A-D), one correct answer,
 * and a mandatory explanation.
 *
 * Validation is expressed with schema-level validators (two rules on the
 * `options` field), not a pre-validate hook — this is reliable across
 * Mongoose versions and populates `err.errors.options`.
 *
 * `duplicateHash` is computed in an async pre-save hook. Async hooks do
 * not take a `next` callback and are therefore not affected by any
 * hook-argument-passing convention changes.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
const QUESTION_TYPES = ['mcq', 'clinical-case', 'surgical-scenario'];
const SOURCES = ['manual', 'ai', 'community'];

const optionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, enum: OPTION_LABELS },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    stem: { type: String, required: true, trim: true, maxlength: 2000 },

    options: {
      type: [optionSchema],
      required: true,
      validate: [
        {
          validator: (arr) => Array.isArray(arr) && arr.length === 4,
          message: 'A question must have exactly 4 options (A, B, C, D).',
        },
        {
          validator: (arr) => {
            if (!Array.isArray(arr) || arr.length !== 4) return true;
            const labels = arr.map((o) => o && o.label);
            const set = new Set(labels);
            return set.size === 4 && OPTION_LABELS.every((l) => set.has(l));
          },
          message: 'Options must have exactly four unique labels A, B, C, D.',
        },
      ],
    },

    correctOption: {
      type: String,
      required: true,
      enum: OPTION_LABELS,
    },

    explanation: { type: String, required: true, trim: true, maxlength: 4000 },

    explanationPerOption: {
      type: [
        {
          label: { type: String, required: true, enum: OPTION_LABELS },
          text: { type: String, required: true, maxlength: 1000 },
        },
      ],
      default: undefined,
    },

    guideline: { type: String, default: '', maxlength: 80, index: true },

    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Topic',
      required: true,
      index: true,
    },

    difficulty: {
      type: String,
      enum: DIFFICULTIES,
      default: 'intermediate',
      index: true,
    },

    questionType: {
      type: String,
      enum: QUESTION_TYPES,
      default: 'mcq',
      index: true,
    },

    tags: { type: [String], default: [], index: true },

    source: { type: String, enum: SOURCES, default: 'manual', index: true },

    verified: { type: Boolean, default: false, index: true },
    reviewedBy: { type: String, default: '' },

    language: { type: String, default: 'en' },

    timesServed: { type: Number, default: 0 },
    timesCorrect: { type: Number, default: 0 },
    timesIncorrect: { type: Number, default: 0 },

    isActive: { type: Boolean, default: true, index: true },

    duplicateHash: { type: String, default: undefined },
  },
  { timestamps: true }
);

questionSchema.index({ duplicateHash: 1 }, { unique: true, sparse: true });
questionSchema.index({ subject: 1, topic: 1, difficulty: 1, isActive: 1 });
questionSchema.index({ subject: 1, questionType: 1, isActive: 1 });
questionSchema.index({ tags: 1, isActive: 1 });

// Async pre-save hook: compute duplicateHash when not already set.
// Async hooks take no `next` parameter and are immune to hook-arg changes.
questionSchema.pre('save', async function () {
  if (!this.duplicateHash) {
    const crypto = require('crypto');
    const parts = [this.stem, ...(this.options || []).map((o) => `${o.label}:${o.text}`)]
      .map((s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim())
      .sort();
    const hash = crypto.createHash('sha1').update(parts.join('|')).digest('hex');
    this.duplicateHash = hash;
  }
});

questionSchema.statics.OPTION_LABELS = OPTION_LABELS;
questionSchema.statics.DIFFICULTIES = DIFFICULTIES;
questionSchema.statics.QUESTION_TYPES = QUESTION_TYPES;
questionSchema.statics.SOURCES = SOURCES;

module.exports = mongoose.model('Question', questionSchema);
