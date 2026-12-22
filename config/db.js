/**
 * config/db.js
 * ---------------------------------------------------------------------------
 * MongoDB Atlas connection lifecycle for MedPrep AI.
 *
 * Exports:
 *   connectDatabase()     → opens the connection (idempotent, retries on failure)
 *   disconnectDatabase()  → closes it cleanly (safe to call twice)
 *   getDatabaseState()    → human-readable state string for /health
 *
 * Retry logic: Atlas SRV DNS lookups from some regions (e.g. West Africa to
 * us-east-1) occasionally fail with a driver TypeError. We retry up to 3
 * times with backoff before giving up.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const env = require('./env');

let isConnected = false;

mongoose.set('strictQuery', true);

mongoose.connection.on('connected', () => {
  console.log('[db] mongoose "connected" event fired');
});

mongoose.connection.on('disconnected', () => {
  isConnected = false;
  console.warn('[db] mongoose "disconnected" event fired');
});

mongoose.connection.on('error', (err) => {
  console.error('[db] mongoose "error" event:', err.message);
});

const CONNECT_ATTEMPTS = 3;
const RETRY_DELAY_MS = [1000, 2000, 3000];

async function connectDatabase() {
  if (isConnected) {
    return mongoose.connection;
  }

  if (!env.mongoUri) {
    throw new Error(
      'MONGODB_URI is not set. Copy .env.example to .env and set the connection string.'
    );
  }

  if (env.mongoUri.includes('your_mongodb_connection_string')) {
    throw new Error(
      'MONGODB_URI still contains the placeholder value. Replace it with your real Atlas connection string.'
    );
  }

  let lastError;

  for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt += 1) {
    try {
      console.log(`[db] Connecting to MongoDB… (attempt ${attempt}/${CONNECT_ATTEMPTS})`);
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 15000,
        socketTimeoutMS: 45000,
      });
      isConnected = true;
      console.log(`[db] Connected to database "${mongoose.connection.name}"`);
      return mongoose.connection;
    } catch (err) {
      lastError = err;
      console.warn(`[db] Attempt ${attempt} failed: ${err.message}`);

      // Reset any half-open connection state before retrying
      try {
        await mongoose.disconnect();
      } catch {
        // ignore — disconnect can throw when never connected
      }

      if (attempt < CONNECT_ATTEMPTS) {
        const delay = RETRY_DELAY_MS[attempt - 1] || 3000;
        console.log(`[db] Retrying in ${delay} ms…`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}

async function disconnectDatabase() {
  if (!isConnected && mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.disconnect();
  isConnected = false;
}

function getDatabaseState() {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = { connectDatabase, disconnectDatabase, getDatabaseState };
