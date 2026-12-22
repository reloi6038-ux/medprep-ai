/**
 * models/ExamSession.js
 * ---------------------------------------------------------------------------
 * One document per exam attempt.
 *
 * `anonymousId` is a client-generated identifier stored in localStorage.
 * It is sent in the X-Anonymous-Id header on every request and lets the
 * history and mistake-review endpoints scope results to one browser
 * without requiring user accounts.
 *
 * `endsAt` is the server-authoritative deadline. For practice mode it is
 * null. `results` is populated once, on submit or auto-submit.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const examSessionSchema = new mongoose.Schema(
  {
    anonymousId: { type: String, default: null, index: true },

    mode: { type: String, enum: ['practice', 'exam'], required: true, index: true },

    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'mixed'],
      default: 'mixed',
    },
    questionType: {
      type: String,
      enum: ['mcq', 'clinical-case', 'surgical-scenario', 'mixed'],
      default: 'mixed',
    },

    questions: [
      {
        _id: false,
        question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
        order: { type: Number, required: true },
      },
    ],

    answers: [
      {
        _id: false,
        question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
        selected: { type: String, enum: ['A', 'B', 'C', 'D', null], default: null },
        flagged: { type: Boolean, default: false },
        answeredAt: { type: Date, default: null },
      },
    ],

    durationMinutes: { type: Number, default: null },
    startedAt: { type: Date, required: true, default: Date.now },
    endsAt: { type: Date, default: null },
    submittedAt: { type: Date, default: null },

    status: {
      type: String,
      enum: ['in-progress', 'submitted', 'expired'],
      default: 'in-progress',
      index: true,
    },
    autoSubmitted: { type: Boolean, default: false },

    results: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

examSessionSchema.index({ status: 1, createdAt: -1 });
examSessionSchema.index({ subject: 1, status: 1 });
examSessionSchema.index({ startedAt: -1 });
examSessionSchema.index({ anonymousId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('ExamSession', examSessionSchema);
