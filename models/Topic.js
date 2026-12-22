/**
 * models/Topic.js
 * ---------------------------------------------------------------------------
 * Topic within a subject (e.g. Cardiology → Heart Failure).
 * Slug is unique per subject, not globally.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    description: { type: String, default: '', maxlength: 500 },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

// Unique compound index — a topic slug is scoped to its subject
topicSchema.index({ subject: 1, slug: 1 }, { unique: true });
topicSchema.index({ subject: 1, order: 1 });
topicSchema.index({ isActive: 1, subject: 1 });

module.exports = mongoose.model('Topic', topicSchema);
