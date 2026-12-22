/**
 * models/AIGeneration.js
 * ---------------------------------------------------------------------------
 * Audit log for every Gemini call. One document per generation request.
 * `contentType` distinguishes questions from revision notes and flashcards.
 * `questionsGenerated` is the item list — its items use `questionId` to refer
 * to the generated item's _id (question, note, or flashcard depending on
 * contentType).
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');

const aiGenerationSchema = new mongoose.Schema(
  {
    contentType: {
      type: String,
      enum: ['question', 'revision-note', 'flashcard', 'assistant-answer'],
      default: 'question',
      index: true,
    },
    promptHash: { type: String, index: true },
    model: { type: String, required: true },
    requestParams: {
      subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject' },
      topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic' },
      difficulty: { type: String },
      questionType: { type: String },
      count: { type: Number },
    },
    status: { type: String, enum: ['success', 'failed', 'partial'], index: true },
    tokensUsed: {
      prompt: { type: Number, default: 0 },
      completion: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    responseTimeMs: { type: Number, default: 0 },
    questionsGenerated: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId },
        status: { type: String, enum: ['saved', 'rejected', 'duplicate', 'existing'] },
        reason: { type: String },
      },
    ],
    error: { type: String, default: '' },
  },
  { timestamps: true }
);

aiGenerationSchema.index({ createdAt: -1 });
aiGenerationSchema.index({ status: 1, createdAt: -1 });
aiGenerationSchema.index({ contentType: 1, createdAt: -1 });

module.exports = mongoose.model('AIGeneration', aiGenerationSchema);

