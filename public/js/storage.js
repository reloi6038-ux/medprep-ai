/**
 * public/js/storage.js
 * ---------------------------------------------------------------------------
 * localStorage wrapper for MedPrep AI. Exposes `window.MedPrep.storage`.
 *
 * Responsibilities:
 *   - Generate and persist the anonymous ID (used as X-Anonymous-Id header)
 *   - Store/retrieve user preferences (theme, default difficulty, etc.)
 *   - Provide a safe read/write API (never throws on quota/privacy errors)
 *
 * This module must load BEFORE api.js — api.js reads the anonymousId from here.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  var KEYS = {
    anonymousId: 'medprep.anonymousId',
    preferences: 'medprep.preferences',
    theme: 'medprep.theme',
    lastBundleVersion: 'medprep.lastBundleVersion',
  };

  // Cached anonymousId so we don't JSON.parse on every request.
  var cachedAnonymousId = null;

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) {
      /* ignore */
    }
  }

  /**
   * Generate a new anonymous ID. Format: anon-<32 hex chars>.
   * Falls back to a Math.random-based ID when crypto.randomUUID is missing.
   */
  function generateAnonymousId() {
    var hex;
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      hex = crypto.randomUUID().replace(/-/g, '');
    } else {
      hex =
        Date.now().toString(36) +
        Math.random().toString(36).slice(2) +
        Math.random().toString(36).slice(2);
      hex = (hex + '0000000000000000000000000000').slice(0, 32);
    }
    return 'anon-' + hex;
  }

  /**
   * Return the persisted anonymous ID, generating one if missing.
   */
  function getAnonymousId() {
    if (cachedAnonymousId) return cachedAnonymousId;
    var existing = read(KEYS.anonymousId, null);
    if (existing && typeof existing === 'string' && existing.length >= 8) {
      cachedAnonymousId = existing;
      return existing;
    }
    var id = generateAnonymousId();
    write(KEYS.anonymousId, id);
    cachedAnonymousId = id;
    return id;
  }

  function resetAnonymousId() {
    remove(KEYS.anonymousId);
    cachedAnonymousId = null;
  }

  function getPreferences() {
    var prefs = read(KEYS.preferences, null);
    return prefs && typeof prefs === 'object' ? prefs : {};
  }

  function setPreferences(partial) {
    var merged = Object.assign({}, getPreferences(), partial || {});
    write(KEYS.preferences, merged);
    return merged;
  }

  function getTheme() {
    var t = read(KEYS.theme, 'auto');
    return t === 'light' || t === 'dark' || t === 'auto' ? t : 'auto';
  }

  function setTheme(theme) {
    if (theme !== 'light' && theme !== 'dark' && theme !== 'auto') theme = 'auto';
    write(KEYS.theme, theme);
    return theme;
  }

  function getLastBundleVersion() {
    return read(KEYS.lastBundleVersion, '');
  }

  function setLastBundleVersion(version) {
    write(KEYS.lastBundleVersion, version || '');
  }

  /**
   * Clear all MedPrep keys from localStorage. Does not touch other apps' keys.
   */
  function clearAll() {
    Object.keys(KEYS).forEach(function (name) {
      remove(KEYS[name]);
    });
    cachedAnonymousId = null;
  }

  window.MedPrep.storage = {
    KEYS: KEYS,
    read: read,
    write: write,
    remove: remove,
    getAnonymousId: getAnonymousId,
    resetAnonymousId: resetAnonymousId,
    getPreferences: getPreferences,
    setPreferences: setPreferences,
    getTheme: getTheme,
    setTheme: setTheme,
    getLastBundleVersion: getLastBundleVersion,
    setLastBundleVersion: setLastBundleVersion,
    clearAll: clearAll,
  };
})();
