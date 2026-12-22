/**
 * services/offlineBundleService.js
 * ---------------------------------------------------------------------------
 * Builds a self-contained offline bundle for a subject (or the whole DB).
 *
 * bundleVersion is computed from ALL matching IDs (not the returned subset),
 * so meta and full-bundle responses agree on the version for the same filter.
 *
 * Shape:
 *   {
 *     bundleVersion, generatedAt,
 *     subject, topics,
 *     questions, answers,         ← answers separated by design
 *     flashcards, revisionNotes,
 *     meta: { questionCount, flashcardCount, noteCount, estimatedSizeBytes }
 *   }
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');
const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const Flashcard = require('../models/Flashcard');
const RevisionNote = require('../models/RevisionNote');
const ApiError = require('../utils/ApiError');

const LIMITS = {
  MAX_QUESTIONS: 200,
  MAX_FLASHCARDS: 200,
  MAX_NOTES: 30,
  MAX_TOPICS: 200,
  DEFAULT_QUESTIONS: 100,
  DEFAULT_FLASHCARDS: 50,
  DEFAULT_NOTES: 10,
  MAX_NOTE_CONTENT_BYTES: 8000,
};

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function clampCount(value, fallback, max) {
  const num = parseInt(value, 10);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(max, num);
}

function truncate(str, maxBytes) {
  if (typeof str !== 'string') return '';
  if (Buffer.byteLength(str, 'utf8') <= maxBytes) return str;
  return str.slice(0, maxBytes) + '\n…(truncated)';
}

/**
 * Resolve subject and topic slugs/ids to their documents.
 * Throws ApiError(404) on unknown subject or topic.
 */
async function resolveSubjectAndTopic({ subject, topic }) {
  let subjectDoc = null;
  if (subject) {
    if (isObjectId(subject)) {
      subjectDoc = await Subject.findById(subject).lean();
    } else {
      subjectDoc = await Subject.findOne({ slug: subject, isActive: true }).lean();
    }
    if (!subjectDoc) {
      throw ApiError.notFound(`Unknown subject "${subject}".`, 'UNKNOWN_SUBJECT');
    }
  }

  let topicDoc = null;
  if (topic && subjectDoc) {
    if (isObjectId(topic)) {
      topicDoc = await Topic.findById(topic).lean();
    } else {
      topicDoc = await Topic.findOne({
        subject: subjectDoc._id,
        slug: topic,
        isActive: true,
      }).lean();
    }
    if (!topicDoc) {
      throw ApiError.notFound(`Unknown topic "${topic}" for subject.`, 'UNKNOWN_TOPIC');
    }
  }

  return { subjectDoc, topicDoc };
}

/**
 * Compute bundleVersion from ALL matching IDs (not the returned subset).
 * Same filter for meta and full bundle → same version for the same content.
 */
async function computeVersionFromFilter({ subjectId, topicId }) {
  const itemFilter = { isActive: true };
  if (subjectId) itemFilter.subject = subjectId;
  if (topicId) itemFilter.topic = topicId;

  const topicFilter = { isActive: true };
  if (subjectId) topicFilter.subject = subjectId;

  const [topicDocs, questionDocs, flashcardDocs, noteDocs] = await Promise.all([
    Topic.find(topicFilter).select('_id').sort({ _id: 1 }).lean(),
    Question.find(itemFilter).select('_id').sort({ _id: 1 }).lean(),
    Flashcard.find(itemFilter).select('_id').sort({ _id: 1 }).lean(),
    RevisionNote.find(itemFilter).select('_id').sort({ _id: 1 }).lean(),
  ]);

  const stable = {
    subject: subjectId ? String(subjectId) : null,
    topic: topicId ? String(topicId) : null,
    topics: topicDocs.map((t) => String(t._id)),
    questions: questionDocs.map((q) => String(q._id)),
    flashcards: flashcardDocs.map((f) => String(f._id)),
    revisionNotes: noteDocs.map((n) => String(n._id)),
  };

  return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex').slice(0, 16);
}

/**
 * GET /api/offline/bundle
 */
async function buildBundle({ subject, topic, questionCount, flashcardCount, noteCount } = {}) {
  const qCount = clampCount(questionCount, LIMITS.DEFAULT_QUESTIONS, LIMITS.MAX_QUESTIONS);
  const fCount = clampCount(flashcardCount, LIMITS.DEFAULT_FLASHCARDS, LIMITS.MAX_FLASHCARDS);
  const nCount = clampCount(noteCount, LIMITS.DEFAULT_NOTES, LIMITS.MAX_NOTES);

  const { subjectDoc, topicDoc } = await resolveSubjectAndTopic({ subject, topic });
  const subjectId = subjectDoc ? subjectDoc._id : null;
  const topicId = topicDoc ? topicDoc._id : null;

  // Topics
  const topicFilter = { isActive: true };
  if (subjectId) topicFilter.subject = subjectId;
  const topics = await Topic.find(topicFilter)
    .sort({ subject: 1, order: 1 })
    .limit(LIMITS.MAX_TOPICS)
    .lean();

  // Questions (answer-safe)
  const qFilter = { isActive: true };
  if (subjectId) qFilter.subject = subjectId;
  if (topicId) qFilter.topic = topicId;

  const questionDocs = await Question.find(qFilter)
    .select('-correctOption -explanation -explanationPerOption -duplicateHash -__v')
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .sort({ createdAt: -1 })
    .limit(qCount)
    .lean();

  const questionIds = questionDocs.map((q) => q._id);

  // Answers — separated array keyed by questionId
  const fullQuestions = await Question.find({ _id: { $in: questionIds } })
    .select('_id correctOption explanation explanationPerOption')
    .lean();
  const answers = fullQuestions.map((q) => ({
    questionId: q._id,
    correctOption: q.correctOption,
    explanation: q.explanation,
    explanationPerOption: q.explanationPerOption || undefined,
  }));

  // Flashcards
  const fFilter = { isActive: true };
  if (subjectId) fFilter.subject = subjectId;
  if (topicId) fFilter.topic = topicId;
  const flashcards = await Flashcard.find(fFilter)
    .select('-__v')
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .sort({ createdAt: -1 })
    .limit(fCount)
    .lean();

  // Revision notes
  const nFilter = { isActive: true };
  if (subjectId) nFilter.subject = subjectId;
  if (topicId) nFilter.topic = topicId;
  const notesRaw = await RevisionNote.find(nFilter)
    .select('-__v')
    .populate('subject', 'name slug')
    .populate('topic', 'name slug')
    .sort({ createdAt: -1 })
    .limit(nCount)
    .lean();

  const revisionNotes = notesRaw.map((n) => ({
    ...n,
    content: truncate(n.content, LIMITS.MAX_NOTE_CONTENT_BYTES),
  }));

  // Version — from ALL matching IDs, not the returned subset
  const bundleVersion = await computeVersionFromFilter({ subjectId, topicId });

  const payload = {
    bundleVersion,
    generatedAt: new Date().toISOString(),
    subject: subjectDoc
      ? { _id: subjectDoc._id, name: subjectDoc.name, slug: subjectDoc.slug }
      : null,
    topics,
    questions: questionDocs,
    answers,
    flashcards,
    revisionNotes,
    meta: {
      questionCount: questionDocs.length,
      flashcardCount: flashcards.length,
      noteCount: revisionNotes.length,
      topicCount: topics.length,
      estimatedSizeBytes: 0,
    },
  };

  payload.meta.estimatedSizeBytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');

  return payload;
}

/**
 * GET /api/offline/bundle/meta
 * Cheap version check — no content fetch, only counts and IDs.
 */
async function buildBundleMeta({ subject, topic } = {}) {
  const { subjectDoc, topicDoc } = await resolveSubjectAndTopic({ subject, topic });
  const subjectId = subjectDoc ? subjectDoc._id : null;
  const topicId = topicDoc ? topicDoc._id : null;

  const itemFilter = { isActive: true };
  if (subjectId) itemFilter.subject = subjectId;
  if (topicId) itemFilter.topic = topicId;

  const topicFilter = { isActive: true };
  if (subjectId) topicFilter.subject = subjectId;

  const [questionCount, flashcardCount, noteCount, topicCount, bundleVersion] = await Promise.all([
    Question.countDocuments(itemFilter),
    Flashcard.countDocuments(itemFilter),
    RevisionNote.countDocuments(itemFilter),
    Topic.countDocuments(topicFilter),
    computeVersionFromFilter({ subjectId, topicId }),
  ]);

  return {
    bundleVersion,
    generatedAt: new Date().toISOString(),
    subject: subjectDoc
      ? { _id: subjectDoc._id, name: subjectDoc.name, slug: subjectDoc.slug }
      : null,
    meta: {
      questionCount,
      flashcardCount,
      noteCount,
      topicCount,
    },
  };
}

module.exports = { buildBundle, buildBundleMeta, LIMITS };
