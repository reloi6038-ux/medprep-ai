/**
 * public/js/clear-data.js
 * ---------------------------------------------------------------------------
 * "Clear local data" action. Removes:
 *   - localStorage keys prefixed with "medprep."
 *   - IndexedDB database "medprep-offline"
 *   - Service Worker caches (CACHE_VERSION entries)
 *   - sessionStorage admin key (does NOT delete server data)
 *
 * Safe by design:
 *   - Requires user confirmation via a modal
 *   - Reports exactly what was cleared
 *   - Does NOT log the user out of external services (they have no accounts)
 *   - Does NOT touch server-side ClientProgress or exam sessions
 *
 * Exposes window.MedPrep.clearData.confirmAndClear()
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function clearLocalStorage() {
    var removed = [];
    try {
      var keys = [];
      for (var i = 0; i < window.localStorage.length; i += 1) {
        var key = window.localStorage.key(i);
        if (key && key.indexOf('medprep.') === 0) keys.push(key);
      }
      keys.forEach(function (k) {
        window.localStorage.removeItem(k);
        removed.push(k);
      });
    } catch (err) {
      console.warn('localStorage clear failed:', err.message);
    }
    return removed;
  }

  function clearIndexedDb() {
    return new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') {
        resolve({ deleted: false, reason: 'not available' });
        return;
      }
      try {
        var req = indexedDB.deleteDatabase('medprep-offline');
        req.onsuccess = function () {
          resolve({ deleted: true });
        };
        req.onerror = function () {
          resolve({ deleted: false, reason: req.error && req.error.message });
        };
        req.onblocked = function () {
          resolve({ deleted: false, reason: 'blocked by another tab' });
        };
      } catch (err) {
        resolve({ deleted: false, reason: err.message });
      }
    });
  }

  async function clearCaches() {
    if (typeof caches === 'undefined') return { deleted: 0 };
    try {
      var keys = await caches.keys();
      var medprepCaches = keys.filter(function (k) {
        return k.indexOf('medprep-') === 0;
      });
      for (var i = 0; i < medprepCaches.length; i += 1) {
        await caches.delete(medprepCaches[i]);
      }
      return { deleted: medprepCaches.length };
    } catch (err) {
      console.warn('Cache clear failed:', err.message);
      return { deleted: 0, reason: err.message };
    }
  }

  function clearSessionAdminKey() {
    try {
      window.sessionStorage.removeItem('medprep.adminKey');
      return true;
    } catch {
      return false;
    }
  }

  async function clearAll() {
    var lsRemoved = clearLocalStorage();
    var sessionRemoved = clearSessionAdminKey();
    var cacheResult = await clearCaches();
    var idbResult = await clearIndexedDb();

    return {
      localStorageKeysRemoved: lsRemoved.length,
      localStorageKeys: lsRemoved,
      adminKeyCleared: sessionRemoved,
      cachesDeleted: cacheResult.deleted,
      indexedDbDeleted: idbResult.deleted,
      indexedDbReason: idbResult.reason || null,
    };
  }

  async function confirmAndClear() {
    var confirmed = window.confirm(
      'Clear all local data?\n\n' +
        'This will remove:\n' +
        '  • Your anonymous ID and preferences\n' +
        '  • All offline bundles and quizzes\n' +
        '  • Your chat history and bookmarks\n' +
        '  • The cached app shell\n\n' +
        'Server-side data is NOT affected. This cannot be undone.'
    );
    if (!confirmed) return null;

    var result = await clearAll();

    // Show a summary
    var lines = ['Local data cleared.'];
    lines.push('• ' + result.localStorageKeysRemoved + ' localStorage keys removed');
    if (result.cachesDeleted > 0) lines.push('• ' + result.cachesDeleted + ' caches cleared');
    if (result.indexedDbDeleted) lines.push('• Offline database deleted');
    if (result.indexedDbReason) lines.push('• Database not deleted: ' + result.indexedDbReason);

    window.alert(lines.join('\n'));

    // Reload the page so the UI reflects the empty state
    window.location.reload();
    return result;
  }

  window.MedPrep.clearData = {
    clearAll: clearAll,
    confirmAndClear: confirmAndClear,
  };

  // Wire any button with [data-clear-local-data]
  function wireButtons() {
    document.querySelectorAll('[data-clear-local-data]').forEach(function (btn) {
      if (btn.dataset.wired === '1') return;
      btn.dataset.wired = '1';
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        confirmAndClear();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireButtons);
  } else {
    wireButtons();
  }
})();
