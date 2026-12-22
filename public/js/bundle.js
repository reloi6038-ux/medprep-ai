/**
 * public/js/bundle.js
 * ---------------------------------------------------------------------------
 * Bundle download + cache service. Depends on storage.js, api.js, idb.js.
 * Exposes `window.MedPrep.bundle`.
 *
 * Public API:
 *   download(subjectSlug, topicSlug?)     → downloads + saves bundle to IDB
 *   checkForUpdates(subjectSlug, topic?)  → returns { hasUpdate, currentVersion, remoteVersion }
 *   getCached(subjectSlug, topicSlug?)    → reads from IDB (returns null if absent)
 *   remove(subjectSlug, topicSlug?)       → deletes bundle from IDB
 *   listCached()                          → all cached bundles
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});

  /**
   * Build the query string for the bundle endpoint.
   */
  function bundleQuery(subjectSlug, topicSlug) {
    var qs = new URLSearchParams();
    qs.set('subject', subjectSlug);
    if (topicSlug) qs.set('topic', topicSlug);
    return qs.toString();
  }

  /**
   * Download a fresh bundle from the server and persist it in IDB.
   * Throws if the network fails.
   */
  async function download(subjectSlug, topicSlug) {
    if (!subjectSlug) throw new Error('A subject slug is required.');
    if (!MedPrep.api) throw new Error('API module not loaded.');

    // Fetch meta first so we can request appropriate counts if needed
    var bundle = await MedPrep.api.get('/api/offline/bundle?' + bundleQuery(subjectSlug, topicSlug));

    if (!bundle || !bundle.bundleVersion) {
      throw new Error('Server returned an invalid bundle.');
    }

    await MedPrep.idb.saveBundle(bundle, subjectSlug, topicSlug);
    return bundle;
  }

  /**
   * Compare the cached version with the server's meta version.
   * Returns { cached, hasUpdate, currentVersion, remoteVersion }.
   */
  async function checkForUpdates(subjectSlug, topicSlug) {
    var cached = await getCached(subjectSlug, topicSlug);
    try {
      var meta = await MedPrep.api.get(
        '/api/offline/bundle/meta?' + bundleQuery(subjectSlug, topicSlug)
      );
      return {
        cached: Boolean(cached),
        hasUpdate: cached
          ? cached.bundleVersion !== meta.bundleVersion
          : true,
        currentVersion: cached ? cached.bundleVersion : null,
        remoteVersion: meta.bundleVersion,
      };
    } catch (err) {
      return {
        cached: Boolean(cached),
        hasUpdate: false,
        currentVersion: cached ? cached.bundleVersion : null,
        remoteVersion: null,
        error: err.message,
      };
    }
  }

  async function getCached(subjectSlug, topicSlug) {
    var record = await MedPrep.idb.getBundle(subjectSlug, topicSlug);
    return record ? record.payload : null;
  }

  async function remove(subjectSlug, topicSlug) {
    return MedPrep.idb.deleteBundle(subjectSlug, topicSlug);
  }

  async function listCached() {
    return MedPrep.idb.listBundles();
  }

  MedPrep.bundle = {
    download: download,
    checkForUpdates: checkForUpdates,
    getCached: getCached,
    remove: remove,
    listCached: listCached,
  };
})();
