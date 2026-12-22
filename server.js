/**
 * server.js
 * ---------------------------------------------------------------------------
 * Entry point for MedPrep AI.
 *
 * Startup:
 *   1. connectDatabase() — opens MongoDB Atlas (idempotent, fails fast).
 *   2. app.listen()      — binds the HTTP port only after the DB is ready.
 *   3. Startup banner    — prints URLs for local dev and Render logs.
 *
 * Shutdown (SIGINT / SIGTERM):
 *   1. server.close()            — stop accepting new HTTP requests.
 *   2. disconnectDatabase()      — close the MongoDB socket pool.
 *   3. process.exit(0)           — clean exit; Render considers the deploy safe.
 * ---------------------------------------------------------------------------
 */

const env = require('./config/env');
const app = require('./app');
const { connectDatabase, disconnectDatabase } = require('./config/db');

let server = null;

/**
 * Close the HTTP server, disconnect the database, and exit cleanly.
 *
 * @param {string} signal - Name of the signal that triggered shutdown.
 */
function shutdown(signal) {
  console.log(`\n[server] ${signal} received — closing HTTP server…`);

  // If the HTTP server was never started (startup failed), just exit.
  if (!server) {
    disconnectDatabase()
      .catch((err) => console.error('[server] Error while disconnecting DB:', err))
      .finally(() => process.exit(0));
    return;
  }

  // Force exit if the graceful path stalls for more than 10 seconds.
  const forceExitTimer = setTimeout(() => {
    console.error('[server] Graceful shutdown timed out — forcing exit.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (err) => {
    if (err) {
      console.error('[server] Error while closing HTTP server:', err);
    }

    try {
      await disconnectDatabase();
      console.log('[server] MongoDB disconnected.');
    } catch (dbErr) {
      console.error('[server] Error while disconnecting from MongoDB:', dbErr);
    }

    console.log('[server] Shutdown complete. Goodbye.');
    process.exit(0);
  });
}

async function start() {
  try {
    await connectDatabase();
  } catch (err) {
    console.error('[server] Failed to connect to MongoDB:', err.message);
    console.error('[server] Fix MONGODB_URI in .env (see Phase 4 §2) and restart.');
    process.exit(1);
  }

  server = app.listen(env.port, () => {
    console.log('');
    console.log('============================================================');
    console.log(`  ${env.appName} — ${env.nodeEnv}`);
    console.log(`  Listening on   http://localhost:${env.port}`);
    console.log(`  Health check   http://localhost:${env.port}/health`);
    console.log('============================================================');
    console.log('');
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
