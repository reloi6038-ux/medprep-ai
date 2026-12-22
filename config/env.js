/**
 * config/env.js — central configuration loader.
 */

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

function readString(key, fallback) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    return fallback;
  }
  return value;
}

function readNumber(key, fallback) {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    console.warn(`[ENV] ${key}="${raw}" is not a valid number — using fallback ${fallback}`);
    return fallback;
  }
  return num;
}

const REQUIRED_VARIABLES = ['MONGODB_URI', 'GEMINI_API_KEY'];

const missing = REQUIRED_VARIABLES.filter((key) => {
  const value = process.env[key];
  return value === undefined || value === '';
});

const placeholders = [];
if ((process.env.MONGODB_URI || '').includes('your_mongodb_connection_string')) {
  placeholders.push('MONGODB_URI');
}
if ((process.env.GEMINI_API_KEY || '').includes('your_gemini_api_key')) {
  placeholders.push('GEMINI_API_KEY');
}

if (missing.length > 0) {
  const message = `Missing required environment variable(s): ${missing.join(', ')}`;
  console.error(`[ENV] ${message}`);
  console.error('[ENV] Copy .env.example to .env and fill in the required values.');
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`[ENV] ${message}`);
  }
}

if (placeholders.length > 0 && process.env.NODE_ENV !== 'test') {
  console.warn(
    `[ENV] Placeholder value(s) still present for: ${placeholders.join(', ')}. ` +
      'Replace them before connecting to MongoDB (Phase 4) or Gemini (Phase 8).'
  );
}

if (!process.env.ADMIN_KEY && process.env.NODE_ENV === 'production') {
  console.warn('[ENV] ADMIN_KEY is not set — write endpoints will be disabled.');
}

const env = {
  nodeEnv: readString('NODE_ENV', 'development'),
  port: readNumber('PORT', 3000),
  appName: readString('APP_NAME', 'MedPrep AI'),
  appUrl: readString('APP_URL', 'http://localhost:3000'),

  mongoUri: readString('MONGODB_URI', ''),

  gemini: {
    apiKey: readString('GEMINI_API_KEY', ''),
    model: readString('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
    fallbackModels: readString('GEMINI_FALLBACK_MODELS', 'gemini-3.1-flash-lite')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    timeoutMs: readNumber('GEMINI_TIMEOUT_MS', 30000),
    maxRetries: readNumber('GEMINI_MAX_RETRIES', 2),
  },

  rateLimit: {
    windowMs: readNumber('RATE_LIMIT_WINDOW_MS', 60000),
    max: readNumber('RATE_LIMIT_MAX_REQUESTS', 60),
  },

  cors: {
    origin: readString('CORS_ORIGIN', 'http://localhost:3000'),
  },

  logLevel: readString('LOG_LEVEL', 'info'),

  adminKey: readString('ADMIN_KEY', ''),
};

env.isProduction = env.nodeEnv === 'production';
env.isDevelopment = env.nodeEnv === 'development';
env.isTest = env.nodeEnv === 'test';

module.exports = env;
