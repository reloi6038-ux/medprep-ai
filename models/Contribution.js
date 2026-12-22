/**
 * models/Contribution.js
 * ---------------------------------------------------------------------------
 * Community submission awaiting moderation. Content shape depends on `type`,
 * so the payload is stored as Mixed. Reviewers approve/reject via admin API
 * (to be added in a later phase).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const contributionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['question', 'clinical-case', 'revision-note', 'flashcard', 'correction'],
      index: true,
    },
    contributorName: { type: String, default: 'Anonymous', maxlength: 100 },
    contributorEmail: { type: String, default: '', maxlength: 200 },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    references: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewNotes: { type: String, default: '', maxlength: 2000 },
    reviewedBy: { type: String, default: '' },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

contributionSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Contribution', contributionSchema);
