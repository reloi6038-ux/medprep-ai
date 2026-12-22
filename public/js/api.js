/**
 * public/js/api.js
 * ---------------------------------------------------------------------------
 * Fetch wrapper for the MedPrep AI backend. Exposes `window.MedPrep.api`.
 *
 * - Automatically sends `X-Anonymous-Id` on every request.
 * - Unwraps `{ success, data, ... }` responses so callers get `data` directly.
 * - Throws a normalized Error with `.status`, `.code`, `.details` on failure.
 *
 * Depends on window.MedPrep.storage — load storage.js first.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function getAnonymousId() {
    if (window.MedPrep.storage && window.MedPrep.storage.getAnonymousId) {
      return window.MedPrep.storage.getAnonymousId();
    }
    return null;
  }

  function buildHeaders(hasBody) {
    var headers = { Accept: 'application/json' };
    if (hasBody) headers['Content-Type'] = 'application/json';
    var id = getAnonymousId();
    if (id) headers['X-Anonymous-Id'] = id;
    return headers;
  }

  /**
   * Core request helper.
   *
   * @param {string} method
   * @param {string} path
   * @param {any} [body]
   * @param {object} [options]
   * @returns {Promise<any>} unwrapped response data
   */
  async function request(method, path, body, options) {
    options = options || {};
    var hasBody = body !== undefined && body !== null;
    var init = {
      method: method,
      headers: buildHeaders(hasBody),
      credentials: 'same-origin',
    };
    if (hasBody) init.body = JSON.stringify(body);
    if (options.signal) init.signal = options.signal;

    var response;
    try {
      response = await fetch(path, init);
    } catch (networkErr) {
      var e = new Error('Network error — please check your connection.');
      e.status = 0;
      e.code = 'NETWORK_ERROR';
      e.details = { message: networkErr && networkErr.message };
      throw e;
    }

    var payload = null;
    var contentType = response.headers.get('content-type') || '';
    if (contentType.indexOf('application/json') !== -1) {
      try {
        payload = await response.json();
      } catch (_) {
        payload = null;
      }
    }

    if (!response.ok) {
      var code = (payload && payload.error && payload.error.code) || 'HTTP_' + response.status;
      var message =
        (payload && payload.error && payload.error.message) ||
        'Request failed with status ' + response.status;
      var error = new Error(message);
      error.status = response.status;
      error.code = code;
      error.details = (payload && payload.error) || null;
      throw error;
    }

    // Unwrap { success, data, meta } if present
    if (payload && typeof payload === 'object' && 'data' in payload) {
      return payload.data;
    }
    return payload;
  }

  function buildQuery(params) {
    if (!params) return '';
    var parts = [];
    Object.keys(params).forEach(function (key) {
      var value = params[key];
      if (value === undefined || value === null || value === '') return;
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
    });
    return parts.length ? '?' + parts.join('&') : '';
  }

  window.MedPrep.api = {
    get: function (path, params) {
      return request('GET', path + buildQuery(params));
    },
    post: function (path, body, options) {
      return request('POST', path, body === undefined ? {} : body, options);
    },
    put: function (path, body, options) {
      return request('PUT', path, body === undefined ? {} : body, options);
    },
    del: function (path, options) {
      return request('DELETE', path, undefined, options);
    },
    request: request,
    buildQuery: buildQuery,
  };
})();
