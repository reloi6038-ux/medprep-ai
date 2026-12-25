/**
 * public/js/achievements-page.js
 * ---------------------------------------------------------------------------
 * Dedicated /achievements page logic. Fetches /api/dashboard, then uses
 * achievementsUI to render the full badge grid.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  function showLoading() {
    var l = document.querySelector('[data-achievements-loading]');
    var c = document.querySelector('[data-achievements-content]');
    if (l) l.hidden = false;
    if (c) c.hidden = true;
  }

  function showContent() {
    var l = document.querySelector('[data-achievements-loading]');
    var c = document.querySelector('[data-achievements-content]');
    if (l) l.hidden = true;
    if (c) c.hidden = false;
  }

  function showError(message) {
    var l = document.querySelector('[data-achievements-loading]');
    if (!l) return;
    l.hidden = false;
    l.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load achievements</h2>' +
      '<p class="empty-state__body">' + String(message) + '</p>' +
      '<p style="margin-top:1rem;">' +
      '<button type="button" class="btn btn-primary" data-retry>Retry</button>' +
      '</p>' +
      '</div>';
    var btn = l.querySelector('[data-retry]');
    if (btn) btn.addEventListener('click', load);
  }

  async function load() {
    showLoading();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showError('You are offline. Reconnect to view your achievements.');
      return;
    }

    try {
      var data = await api.get('/api/dashboard');
      if (!data || !data.totals) {
        showError('Unexpected response from server.');
        return;
      }

      if (window.MedPrep && window.MedPrep.achievementsUI) {
        window.MedPrep.achievementsUI.render('[data-achievements-grid]', data, {});
        window.MedPrep.achievementsUI.watch(data, {});
      }

      showContent();
    } catch (err) {
      showError(err.message || 'Unknown error');
    }
  }

  function boot() {
    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
