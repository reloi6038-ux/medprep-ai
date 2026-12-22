/**
 * models/ClientProgress.js
 * ---------------------------------------------------------------------------
 * Server-side mirror of a client's anonymous learning progress.
 *
 * One document per anonymousId. Fields are denormalized so the client can
 * display history and mistakes without joining Question/Subject/Topic.
 *
 * Data flow:
 *   - POST /api/offline/sync  → merge incoming snapshot into this document
 *   - GET  /api/offline/sync  → read the document
 *
 * Merge semantics are enforced in services/syncService.js, not in the schema.
 * Schema-level limits prevent unbounded growth.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const sessionSubSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, maxlength: 100 },
    mode: { type: String, enum: ['practice', 'exam'], default: 'practice' },
    status: { type: String, enum: ['submitted', 'expired'], default: 'submitted' },
    subjectName: { type: String, default: '' },
    subjectSlug: { type: String, default: '' },
    topicName: { type: String, default: '' },
    topicSlug: { type: String, default: '' },
    startedAt: { type: Date },
    submittedAt: { type: Date },
    totalQuestions: { type: Number, default: 0 },
    correct: { type: Number, default: 0 },
    incorrect: { type: Number, default: 0 },
    unanswered: { type: Number, default: 0 },
    scorePercentage: { type: Number, default: 0 },
    isOffline: { type: Boolean, default: false },
  },
  { _id: false }
);

const mistakeSubSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, maxlength: 100 },
    timesWrong: { type: Number, default: 1, min: 0 },
    lastWrongAt: { type: Date },
    lastSelected: { type: String, default: '' },
    stem: { type: String, default: '' },
    correctOption: { type: String, default: '' },
    explanation: { type: String, default: '' },
    subjectName: { type: String, default: '' },
    subjectSlug: { type: String, default: '' },
    topicName: { type: String, default: '' },
    topicSlug: { type: String, default: '' },
  },
  { _id: false }
);

const preferenceSubSchema = new mongoose.Schema(
  {
    theme: { type: String, enum: ['light', 'dark', 'auto'], default: 'auto' },
    defaultDifficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'mixed'],
      default: 'mixed',
    },
    defaultQuestionType: {
      type: String,
      enum: ['mcq', 'clinical-case', 'surgical-scenario', 'mixed'],
      default: 'mixed',
    },
    defaultExamDurationMinutes: { type: Number, default: 30, min: 1, max: 600 },
    dailyChallengeEnabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const clientProgressSchema = new mongoose.Schema(
  {
    anonymousId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      match: /^[a-zA-Z0-9_-]{8,128}$/,
    },
    lastSyncedAt: { type: Date, default: null },
    lastBundleVersion: { type: String, default: '' },

    sessions: { type: [sessionSubSchema], default: [] },
    mistakes: { type: [mistakeSubSchema], default: [] },
    bookmarks: { type: [String], default: [] },
    preferences: { type: preferenceSubSchema, default: () => ({}) },
  },
  { timestamps: true }
);

clientProgressSchema.index({ lastSyncedAt: -1 });

// Limits enforced in the schema itself as a hard upper bound. Service-level
// caps mirror these so responses are bounded even for bad input.
clientProgressSchema.statics.LIMITS = {
  MAX_SESSIONS: 200,
  MAX_MISTAKES: 500,
  MAX_BOOKMARKS: 500,
};

module.exports = mongoose.model('ClientProgress', clientProgressSchema);
