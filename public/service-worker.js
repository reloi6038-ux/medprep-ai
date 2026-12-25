/**
 * public/service-worker.js
 * ---------------------------------------------------------------------------
 * MedPrep AI service worker.
 *
 * Caching strategy:
 *   - App shell (HTML, CSS, JS, manifest, icons): cache-first, revalidate
 *     in background. All files listed in APP_SHELL are cached at install
 *     time, so pages load instantly on repeat visits and work offline.
 *   - API requests (/api/*): network-first, no fallback to cache. AI and
 *     sync endpoints must always be fresh; when offline they fail fast and
 *     the UI shows an error.
 *   - Navigation requests (document): try cache first for known routes,
 *     fall back to /offline.html when the network is unavailable and no
 *     cached copy exists.
 *
 * Bumping CACHE_VERSION invalidates all caches on the next activation.
 * ---------------------------------------------------------------------------
 */

const CACHE_VERSION = 'medprep-v8';
const APP_SHELL = [
  // Pages
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/icons/icon.svg',
  '/subjects',
  '/history',
  '/mistakes',
  '/assistant',
  '/quiz',
  '/play',
  '/results',
  '/dashboard',
  '/flashcards',
  '/notes',
  '/notes/any',
  '/admin',
  '/calculators',
  '/labs',
  '/achievements',
  // Stylesheets
  '/css/tokens.css',
  '/css/themes.css',
  '/css/base.css',
  '/css/components.css',
  '/css/landing.css',
  '/css/subjects.css',
  '/css/quiz.css',
  '/css/results.css',
  '/css/assistant.css',
  '/css/dashboard.css',
  '/css/flashcards.css',
  '/css/notes.css',
  '/css/admin.css',
  '/css/toast.css',
  '/css/calculators.css',
  '/css/labs.css',
  '/css/celebrate.css',
  '/css/bottom-nav.css',
  '/css/shortcuts.css',
  '/css/achievements.css',
  // Scripts
  '/js/theme-bootstrap.js',
  '/js/storage.js',
  '/js/api.js',
  '/js/markdown.js',
  '/js/chrome.js',
  '/js/home.js',
  '/js/subjects.js',
  '/js/subject.js',
  '/js/quiz.js',
  '/js/play.js',
  '/js/timer.js',
  '/js/results.js',
  '/js/history.js',
  '/js/mistakes.js',
  '/js/assistant.js',
  '/js/pwa.js',
  '/js/idb.js',
  '/js/offline.js',
  '/js/bundle.js',
  '/js/sm2.js',
  '/js/dashboard.js',
  '/js/flashcards.js',
  '/js/notes.js',
  '/js/note.js',
  '/js/admin.js',
  '/js/clear-data.js',
  '/js/toast.js',
  '/js/calculators.js',
  '/js/calculators-page.js',
  '/js/lab-ranges.js',
  '/js/labs-page.js',
  '/js/celebrate.js',
  '/js/bottom-nav.js',
  '/js/shortcuts.js',
  '/js/share.js',
  '/js/export-csv.js',
  '/js/achievements.js',
  '/js/achievements-ui.js',
  '/js/achievements-page.js',
];

// ---------- install: pre-cache the app shell ----------

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        // Add each entry individually so one 404 does not block the whole install.
        Promise.all(
          APP_SHELL.map((url) =>
            cache.add(url).catch((err) => {
              // eslint-disable-next-line no-console
              console.warn('[sw] failed to cache', url, err.message);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// ---------- activate: clean up old caches ----------

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

// ---------- fetch: strategy routing ----------

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Only handle GETs. POST/PUT/DELETE go straight to the network.
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Same-origin only
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache the service worker itself, the version endpoint, or API calls
  if (
    url.pathname === '/service-worker.js' ||
    url.pathname === '/health' ||
    url.pathname.startsWith('/api/')
  ) {
    // Let the browser handle it (network-only)
    return;
  }

  // Navigation requests (document): try cache first, fall back to offline
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            // Cache a copy of the successful page
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match('/offline.html'));
      })
    );
    return;
  }

  // Static assets (CSS, JS, icons, manifest): cache-first
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Refresh the cache in the background (stale-while-revalidate)
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, response));
            }
          })
          .catch(() => {
            /* offline — keep the cached version */
          });
        return cached;
      }
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});







