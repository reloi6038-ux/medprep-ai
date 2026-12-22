/**
 * middleware/notFoundHandler.js
 * ---------------------------------------------------------------------------
 * Runs after every route. Produces two shapes depending on the request path:
 *
 *   /api/*  → JSON: { success: false, error: { code, message } }
 *   other   → plain text "Not Found"
 *
 * The JSON shape matches the one produced by errorHandler.js so the
 * frontend can treat all errors uniformly.
 * ---------------------------------------------------------------------------
 */

function notFoundHandler(req, res) {
  // API routes → structured JSON
  if (req.path.startsWith('/api')) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found.`,
      },
    });
  }

  // Everything else → plain text (SPA fallback arrives in Phase 16)
  return res.status(404).type('text/plain').send('Not Found');
}

module.exports = notFoundHandler;
