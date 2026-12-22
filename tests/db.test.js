/**
 * tests/db.test.js
 * ---------------------------------------------------------------------------
 * MongoDB Atlas connection tests.
 *
 * The suite is skipped automatically when MONGODB_URI is missing or still
 * contains a .env.example placeholder. This keeps CI green on fresh clones
 * while still exercising the connection on developer machines that have a
 * real Atlas cluster configured.
 *
 * Timeouts are intentionally generous: a cold connection from regions far
 * from the Atlas cluster (e.g. West Africa → us-east-1) can take 20-30 s
 * because of DNS SRV lookups, TLS handshake, and SCRAM auth.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase, getDatabaseState } = require('../config/db');

// A "real" URI starts with mongodb:// or mongodb+srv:// and is not the placeholder.
const hasRealUri =
  typeof env.mongoUri === 'string' &&
  (env.mongoUri.startsWith('mongodb://') || env.mongoUri.startsWith('mongodb+srv://')) &&
  !env.mongoUri.includes('your_mongodb_connection_string') &&
  !env.mongoUri.includes('<db_password>') &&
  !env.mongoUri.includes('<db_username>');

const describeIfDb = hasRealUri ? describe : describe.skip;

if (!hasRealUri) {
  console.warn(
    '\n[tests/db.test.js] Skipping DB connection tests — MONGODB_URI is a placeholder.\n'
  );
}

describeIfDb('MongoDB connection (Phase 4)', () => {
  beforeAll(async () => {
    await connectDatabase();
  }, 120000); // 2 minutes — generous for cold Atlas connections

  afterAll(async () => {
    await disconnectDatabase();
  }, 30000);

  test('mongoose reports readyState = 1 (connected)', () => {
    expect(mongoose.connection.readyState).toBe(1);
  });

  test('getDatabaseState() returns "connected"', () => {
    expect(getDatabaseState()).toBe('connected');
  });

  test('connection.name is "medprep" (the database from the URI)', () => {
    // The URI must contain /medprep — see Phase 4 §2.5.
    expect(mongoose.connection.name).toBe('medprep');
  });

  test(
    'admin ping succeeds',
    async () => {
      const result = await mongoose.connection.db.admin().ping();
      expect(result.ok).toBe(1);
    },
    30000 // explicit per-test timeout — ping can be slow on cold connections
  );

  test('connectDatabase() is idempotent (safe to call twice)', async () => {
    const before = mongoose.connection.readyState;
    await connectDatabase();
    expect(mongoose.connection.readyState).toBe(before);
  });
});
