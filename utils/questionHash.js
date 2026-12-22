/**
 * utils/questionHash.js
 * ---------------------------------------------------------------------------
 * Deterministic hash for duplicate detection. Mirrors the pre-save hook in
 * models/Question.js so hashes computed here match hashes computed there.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function computeQuestionHash(stem, options = []) {
  const parts = [stem, ...(options || []).map((option) => `${option.label}:${option.text}`)]
    .map(normalizeText)
    .sort();

  return crypto.createHash('sha1').update(parts.join('|')).digest('hex');
}

function stemTokens(stem) {
  return new Set(
    normalizeText(stem)
      .split(' ')
      .filter((token) => token.length > 2)
  );
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;

  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }

  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

module.exports = { computeQuestionHash, normalizeText, stemTokens, jaccard };
