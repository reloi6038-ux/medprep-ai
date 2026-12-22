/**
 * models/Flashcard.js
 * ---------------------------------------------------------------------------
 * Simple Q/A card. Front = question/prompt, Back = answer/explanation.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const flashcardSchema = new mongoose.Schema(
  {
    front: { type: String, required: true, trim: true, maxlength: 800 },
    back: { type: String, required: true, trim: true, maxlength: 2000 },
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
    tags: { type: [String], default: [] },
    source: { type: String, enum: ['manual', 'ai', 'community'], default: 'manual' },
    verified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

flashcardSchema.index({ subject: 1, difficulty: 1, isActive: 1 });

module.exports = mongoose.model('Flashcard', flashcardSchema);
