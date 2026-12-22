/**
 * services/responseParser.js
 * ---------------------------------------------------------------------------
 * Parses the text returned by Gemini. Even with responseMimeType set to
 * application/json, models occasionally wrap JSON in code fences or add
 * trailing commas. This module:
 *
 *   1. Strips markdown code fences.
 *   2. Extracts the first JSON array/object from surrounding prose.
 *   3. Tries strict JSON.parse first.
 *   4. Falls back to a small repair pass (smart quotes, trailing commas).
 *   5. Throws ApiError(502, 'AI_INVALID_RESPONSE') when nothing works.
 * ---------------------------------------------------------------------------
 */

const ApiError = require('../utils/ApiError');

function stripCodeFences(text) {
  let value = String(text || '').trim();

  if (value.startsWith('```')) {
    value = value.replace(/^```[a-zA-Z]*\s*/, '');
    value = value.replace(/```\s*$/, '');
  }

  return value.trim();
}

function extractJson(text) {
  const firstArray = text.indexOf('[');
  const firstObject = text.indexOf('{');

  let start = -1;
  let closing = null;

  if (firstArray !== -1 && (firstObject === -1 || firstArray < firstObject)) {
    start = firstArray;
    closing = ']';
  } else if (firstObject !== -1) {
    start = firstObject;
    closing = '}';
  }

  if (start === -1) return text;

  const end = text.lastIndexOf(closing);
  if (end === -1 || end < start) return text;

  return text.slice(start, end + 1);
}

function repairJson(text) {
  return text
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/^\uFEFF/, '');
}

function parseJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'Gemini returned an empty response.');
  }

  const candidate = extractJson(stripCodeFences(text));

  try {
    return JSON.parse(candidate);
  } catch {
    // fall through to repair
  }

  try {
    return JSON.parse(repairJson(candidate));
  } catch (repairError) {
    throw new ApiError(
      502,
      'AI_INVALID_RESPONSE',
      `Gemini returned invalid JSON: ${repairError.message}`
    );
  }
}

module.exports = { parseJson, stripCodeFences, extractJson, repairJson };
