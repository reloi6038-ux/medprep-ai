/**
 * services/revisionNoteValidator.js
 * ---------------------------------------------------------------------------
 * Validates and normalises a raw revision note object returned by Gemini.
 *
 * Rules:
 *   - title: 5-200 characters
 *   - content: 200-15000 characters (markdown)
 *   - summary: optional, up to 500 characters
 *   - keyPoints: 1-15 strings, each up to 400 characters
 * ---------------------------------------------------------------------------
 */

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateRevisionNote(raw) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['revision note must be an object'] };
  }

  const title = cleanString(raw.title);
  const content = cleanString(raw.content);
  const summary = cleanString(raw.summary);

  const rawKeyPoints = Array.isArray(raw.keyPoints) ? raw.keyPoints : [];
  const keyPoints = rawKeyPoints.map(cleanString).filter(Boolean).slice(0, 15);

  if (title.length < 5) errors.push('title must be at least 5 characters');
  if (title.length > 200) errors.push('title must be at most 200 characters');

  if (content.length < 200) errors.push('content must be at least 200 characters');
  if (content.length > 15000) errors.push('content must be at most 15000 characters');

  if (summary.length > 500) errors.push('summary must be at most 500 characters');

  if (keyPoints.length < 1) errors.push('at least one key point is required');
  if (rawKeyPoints.length > 15) errors.push('at most 15 key points are allowed');
  if (keyPoints.some((point) => point.length > 400)) {
    errors.push('each key point must be at most 400 characters');
  }

  if (errors.length > 0) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    normalized: { title, content, summary, keyPoints },
  };
}

module.exports = { validateRevisionNote };
