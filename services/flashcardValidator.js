/**
 * services/flashcardValidator.js
 * ---------------------------------------------------------------------------
 * Validates and normalises a raw flashcard object returned by Gemini.
 *
 * Rules:
 *   - front: 10-800 characters
 *   - back: 5-2000 characters
 *   - difficulty: beginner | intermediate | advanced (defaults to request)
 *   - tags: max 8, each max 40 characters
 * ---------------------------------------------------------------------------
 */

const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
const MAX_TAGS = 8;

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateFlashcard(raw, { difficulty } = {}) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['flashcard must be an object'] };
  }

  const front = cleanString(raw.front);
  const back = cleanString(raw.back);

  if (front.length < 10) errors.push('front must be at least 10 characters');
  if (front.length > 800) errors.push('front must be at most 800 characters');

  if (back.length < 5) errors.push('back must be at least 5 characters');
  if (back.length > 2000) errors.push('back must be at most 2000 characters');

  let normalizedDifficulty = cleanString(raw.difficulty).toLowerCase();
  if (!DIFFICULTIES.includes(normalizedDifficulty)) {
    if (difficulty && DIFFICULTIES.includes(difficulty)) normalizedDifficulty = difficulty;
    else errors.push('difficulty must be beginner, intermediate or advanced');
  } else if (
    difficulty &&
    DIFFICULTIES.includes(difficulty) &&
    normalizedDifficulty !== difficulty
  ) {
    normalizedDifficulty = difficulty;
  }

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map(cleanString)
        .filter(Boolean)
        .slice(0, MAX_TAGS)
        .map((tag) => tag.slice(0, 40))
    : [];

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    normalized: { front, back, difficulty: normalizedDifficulty, tags },
  };
}

module.exports = { validateFlashcard, DIFFICULTIES };
