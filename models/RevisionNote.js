/**
 * models/RevisionNote.js
 * ---------------------------------------------------------------------------
 * Structured revision notes. `content` is markdown. `wordCount` is computed
 * in an async pre-save hook (no `next` callback, so immune to Mongoose 8's
 * hook-argument convention).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const revisionNoteSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true, unique: true },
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
    summary: { type: String, default: '', maxlength: 500 },
    content: { type: String, required: true, maxlength: 100000 },
    keyPoints: { type: [String], default: [] },
    wordCount: { type: Number, default: 0 },
    source: { type: String, enum: ['manual', 'ai', 'community'], default: 'manual' },
    verified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

revisionNoteSchema.index({ subject: 1, topic: 1, isActive: true });

// Async pre-save hook: no `next` callback. Mongoose awaits the returned promise.
revisionNoteSchema.pre('save', async function () {
  if (this.content) {
    this.wordCount = this.content.trim().split(/\s+/).filter(Boolean).length;
  }
});

module.exports = mongoose.model('RevisionNote', revisionNoteSchema);
