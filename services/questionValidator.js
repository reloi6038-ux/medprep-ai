/**
 * services/questionValidator.js
 * ---------------------------------------------------------------------------
 * Validates and normalises a raw question object returned by Gemini.
 * This is the gate that stops malformed AI content from reaching MongoDB.
 *
 * Rules enforced:
 *   - stem 10–2000 chars
 *   - exactly four options, labelled A, B, C, D once each
 *   - each option text 1–500 chars
 *   - correctOption is one of A–D and matches an option label
 *   - explanation 20–4000 chars
 *   - difficulty is beginner | intermediate | advanced
 *   - tags: max 8, each max 40 chars
 * ---------------------------------------------------------------------------
 */

const OPTION_LABELS = ['A', 'B', 'C', 'D'];
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
const MAX_OPTION_TEXT = 500;
const MAX_TAGS = 8;

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeLabel(value) {
  const raw = cleanString(value)
    .toUpperCase()
    .replace(/^OPTION\s*/i, '')
    .replace(/[^A-D]/g, '');
  return raw.slice(0, 1);
}

function validateQuestion(raw, { difficulty, questionType = 'mcq' } = {}) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['question must be an object'] };
  }

  const stem = cleanString(raw.stem);
  if (stem.length < 10) errors.push('stem must be at least 10 characters');
  if (stem.length > 2000) errors.push('stem must be at most 2000 characters');

  const rawOptions = Array.isArray(raw.options) ? raw.options : [];
  const options = rawOptions.map((option) => ({
    label: normalizeLabel(option && option.label),
    text: cleanString(option && option.text),
  }));

  if (options.length !== 4) errors.push('question must have exactly 4 options');

  const labels = new Set(options.map((option) => option.label));
  if (labels.size !== 4 || !OPTION_LABELS.every((label) => labels.has(label))) {
    errors.push('options must be labelled A, B, C, D exactly once');
  }

  if (options.some((option) => !option.text || option.text.length > MAX_OPTION_TEXT)) {
    errors.push(`each option must have text (max ${MAX_OPTION_TEXT} characters)`);
  }

  const correctOption = normalizeLabel(raw.correctOption);
  if (!OPTION_LABELS.includes(correctOption)) errors.push('correctOption must be A, B, C or D');
  if (options.length === 4 && !options.some((option) => option.label === correctOption)) {
    errors.push('correctOption does not match any option label');
  }

  const explanation = cleanString(raw.explanation);
  if (explanation.length < 20) errors.push('explanation must be at least 20 characters');
  if (explanation.length > 4000) errors.push('explanation must be at most 4000 characters');

  // Optional: guideline reference (e.g. "NICE 2024")
  let guideline;
  const rawGuideline = cleanString(raw.guideline);
  if (rawGuideline) {
    if (rawGuideline.length > 80) {
      errors.push('guideline must be at most 80 characters');
    } else {
      guideline = rawGuideline;
    }
  }

  let normalizedDifficulty = cleanString(raw.difficulty).toLowerCase();
  if (!DIFFICULTIES.includes(normalizedDifficulty)) {
    if (difficulty && DIFFICULTIES.includes(difficulty)) normalizedDifficulty = difficulty;
    else errors.push('difficulty must be beginner, intermediate or advanced');
  } else if (
    difficulty &&
    DIFFICULTIES.includes(difficulty) &&
    normalizedDifficulty !== difficulty
  ) {
    normalizedDifficulty = difficulty; // the request wins
  }

  let explanationPerOption;
  if (Array.isArray(raw.explanationPerOption) && raw.explanationPerOption.length === 4) {
    const perOption = raw.explanationPerOption.map((entry) => ({
      label: normalizeLabel(entry && entry.label),
      text: cleanString(entry && entry.text),
    }));
    const perLabels = new Set(perOption.map((entry) => entry.label));

    const validPerOption =
      perLabels.size === 4 &&
      OPTION_LABELS.every((label) => perLabels.has(label)) &&
      perOption.every((entry) => entry.text && entry.text.length <= 1000);

    if (validPerOption) explanationPerOption = perOption;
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
    normalized: {
      stem,
      options,
      correctOption,
      explanation,
      explanationPerOption,
      difficulty: normalizedDifficulty,
      questionType,
      tags,
      guideline,
    },
  };
}

module.exports = { validateQuestion, OPTION_LABELS, DIFFICULTIES };
