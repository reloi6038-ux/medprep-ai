/**
 * services/duplicateDetector.js
 * ---------------------------------------------------------------------------
 * Two-layer duplicate detection for generated questions:
 *
 *   1. Exact hash match against the unique duplicateHash index and against
 *      hashes already seen in the current batch.
 *   2. Near-duplicate stem check: Jaccard similarity of stem tokens against
 *      recent questions in the same subject. Threshold 0.85.
 *
 * The candidate query is capped at 500 recent questions to keep it bounded.
 * ---------------------------------------------------------------------------
 */

const Question = require('../models/Question');
const { stemTokens, jaccard } = require('../utils/questionHash');

const NEAR_DUPLICATE_THRESHOLD = 0.85;
const MAX_CANDIDATES = 500;

async function findDuplicate({ hash, stem, subjectId, existingHashes }) {
  if (hash && existingHashes && existingHashes.has(hash)) {
    return { duplicate: true, reason: 'duplicate-within-batch' };
  }

  if (hash) {
    const byHash = await Question.findOne({ duplicateHash: hash }).select('_id').lean();
    if (byHash) {
      return { duplicate: true, reason: 'duplicate-in-database', questionId: byHash._id };
    }
  }

  const candidates = await Question.find({ subject: subjectId, isActive: true })
    .select('stem')
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATES)
    .lean();

  const tokens = stemTokens(stem);

  for (const candidate of candidates) {
    if (jaccard(tokens, stemTokens(candidate.stem)) >= NEAR_DUPLICATE_THRESHOLD) {
      return {
        duplicate: true,
        reason: 'near-duplicate-stem',
        questionId: candidate._id,
      };
    }
  }

  return { duplicate: false };
}

module.exports = { findDuplicate, NEAR_DUPLICATE_THRESHOLD };
