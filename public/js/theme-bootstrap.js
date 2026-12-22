/**
 * public/js/theme-bootstrap.js
 * ---------------------------------------------------------------------------
 * Runs SYNCHRONOUSLY in <head> before CSS to apply the saved theme and
 * prevent a flash of wrong theme (FOUC).
 *
 * Loaded as <script src="/js/theme-bootstrap.js"></script> — NO defer and
 * NO async, because it MUST run before the first paint.
 *
 * Reads localStorage directly (no dependency on storage.js, which loads
 * later with defer).
 *
 * Why this file exists as a separate script:
 *   Helmet sets `Content-Security-Policy: script-src 'self'`, which blocks
 *   inline <script> blocks. Moving the logic here satisfies the CSP.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  try {
    var raw = window.localStorage.getItem('medprep.theme');
    var theme = raw ? JSON.parse(raw) : 'auto';
    var dark =
      theme === 'dark' ||
      (theme === 'auto' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  } catch {
    /* localStorage may be blocked (private mode) — ignore and continue */
  }
})();
