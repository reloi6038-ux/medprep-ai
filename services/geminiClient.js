/**
 * services/geminiClient.js
 * ---------------------------------------------------------------------------
 * The only place in MedPrep AI that talks to the Gemini SDK.
 *
 * Phase 22 hardening:
 *   - statusOf() also parses `"code":503` from the SDK's JSON error message.
 *   - Model fallback chain: on 503 (capacity) or 404 (retired model), switch
 *     to the next model in env.gemini.fallbackModels instead of retrying the
 *     overloaded one.
 *   - Longer exponential backoff for transient network errors.
 * ---------------------------------------------------------------------------
 */

const { GoogleGenAI } = require('@google/genai');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

let client = null;

function getClient() {
  if (client) return client;

  if (!env.gemini.apiKey || env.gemini.apiKey.includes('your_gemini_api_key')) {
    throw new ApiError(
      503,
      'AI_DISABLED',
      'Gemini API key is not configured. Set GEMINI_API_KEY in .env.'
    );
  }

  client = new GoogleGenAI({
    apiKey: env.gemini.apiKey,
    httpOptions: { timeout: env.gemini.timeoutMs },
  });

  return client;
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const RETRYABLE_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
]);
const RETRYABLE_MESSAGE =
  /timeout|timed out|fetch failed|network|socket hang up|resource_exhausted|rate limit|quota/i;

function statusOf(err) {
  if (!err) return null;
  if (typeof err.status === 'number') return err.status;
  if (typeof err.statusCode === 'number') return err.statusCode;

  const message = String(err.message || '');

  // The @google/genai SDK embeds the raw API error body in err.message:
  //   {"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}
  const codeMatch = /"code"\s*:\s*(\d{3})/.exec(message);
  if (codeMatch) return Number(codeMatch[1]);

  const statusMatch = /(?:status(?: code)?|HTTP)\s*[:=]?\s*(\d{3})/i.exec(message);
  return statusMatch ? Number(statusMatch[1]) : null;
}

function isRetryable(err) {
  const status = statusOf(err);
  if (status && RETRYABLE_STATUS.has(status)) return true;
  if (typeof err.code === 'string' && RETRYABLE_CODES.has(err.code)) return true;
  if (err.name === 'AbortError' || err.name === 'TimeoutError') return true;
  return RETRYABLE_MESSAGE.test(String(err.message || ''));
}

function toApiError(err) {
  if (err instanceof ApiError) return err;

  const status = statusOf(err);
  const message = String((err && err.message) || 'Unknown Gemini error');

  if (status === 429 || /resource_exhausted|quota exceeded|rate limit/i.test(message)) {
    return new ApiError(
      429,
      'AI_QUOTA_EXCEEDED',
      'Gemini rate limit reached. Please wait a minute and try again.'
    );
  }

  if (status === 400 || /api key not valid|invalid argument/i.test(message)) {
    return new ApiError(
      502,
      'AI_REQUEST_REJECTED',
      `Gemini rejected the request: ${message.slice(0, 200)}`
    );
  }

  return new ApiError(
    503,
    'AI_UNAVAILABLE',
    `Gemini is unavailable: ${message.slice(0, 200)}`
  );
}

function modelsToTry() {
  const primary = env.gemini.model;
  const fallbacks = Array.isArray(env.gemini.fallbackModels)
    ? env.gemini.fallbackModels
    : [];
  return [primary, ...fallbacks.filter((m) => m && m !== primary)];
}

async function generateJson({
  prompt,
  systemInstruction,
  responseSchema,
  temperature = 0.8,
  maxOutputTokens = 4096,
}) {
  if (!prompt) throw ApiError.badRequest('A prompt is required.');

  const maxAttemptsPerModel = Math.max(1, Number(env.gemini.maxRetries) + 1);
  const models = modelsToTry();
  let lastError = null;

  for (let modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
    const model = models[modelIndex];
    const isLastModel = modelIndex === models.length - 1;

    for (let attempt = 1; attempt <= maxAttemptsPerModel; attempt += 1) {
      const startedAt = Date.now();

      try {
        const response = await getClient().models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
            temperature,
            maxOutputTokens,
          },
        });

        const text = typeof response.text === 'string' ? response.text : '';
        const usage = response.usageMetadata || {};

        if (modelIndex > 0) {
          console.warn(
            `[gemini] Fell back to model "${model}" after ${modelIndex} model failure(s).`
          );
        }

        return {
          text,
          model,
          responseTimeMs: Date.now() - startedAt,
          tokens: {
            prompt: usage.promptTokenCount || 0,
            completion: usage.candidatesTokenCount || 0,
            total: usage.totalTokenCount || 0,
          },
        };
      } catch (err) {
        lastError = err;
        const status = statusOf(err);

        // 503 = capacity, 404 = model retired. Neither is fixed by retrying
        // the same model — switch to the next model in the chain immediately.
        if ((status === 503 || status === 404) && !isLastModel) {
          console.warn(
            `[gemini] "${model}" returned ${status} — switching to fallback model "${models[modelIndex + 1]}".`
          );
          break;
        }

        if (!isRetryable(err)) {
          throw toApiError(err);
        }

        if (attempt === maxAttemptsPerModel) break;

        const delayMs =
          Math.min(15000, 1000 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 500);

        console.warn(
          `[gemini] ${model} attempt ${attempt}/${maxAttemptsPerModel} failed (${err.message}). Retrying in ${delayMs} ms…`
        );

        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw toApiError(lastError);
}

function resetClient() {
  client = null;
}

module.exports = { generateJson, resetClient };
