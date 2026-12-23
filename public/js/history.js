/**
 * public/js/history.js
 * ---------------------------------------------------------------------------
 * History page logic. Fetches GET /api/exams/history with pagination and
 * renders session cards. Each card links to /results?session=<id>.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  var state = {
    page: 1,
    limit: 10,
    total: 0,
    pages: 1,
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function showLoading() {
    var loading = document.querySelector('[data-history-loading]');
    var content = document.querySelector('[data-history-content]');
    if (loading) loading.hidden = false;
    if (content) content.hidden = true;
  }

  function showContent() {
    var loading = document.querySelector('[data-history-loading]');
    var content = document.querySelector('[data-history-content]');
    if (loading) loading.hidden = true;
    if (content) content.hidden = false;
  }

  function showError(message) {
    var loading = document.querySelector('[data-history-loading]');
    if (!loading) return;
    loading.hidden = false;
    loading.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load history</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '<p style="margin-top:1rem;">' +
      '<button type="button" class="btn btn-primary" data-retry>Retry</button>' +
      '</p>' +
      '</div>';
    var retry = loading.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', loadPage);
  }

  function scoreClass(pct) {
    if (pct < 50) return ' history-item__pct--very-low';
    if (pct < 70) return ' history-item__pct--low';
    return '';
  }

  function renderItem(item) {
    var pct = Math.round(item.scorePercentage || 0);
    var modeLabel = item.mode === 'exam' ? 'Exam' : 'Practice';
    var subjectName = item.subject && item.subject.name ? item.subject.name : 'General';
    var dateStr = formatDate(item.submittedAt || item.startedAt);

    return (
      '<li class="history-item">' +
      '<div class="history-item__main">' +
      '<div class="history-item__meta">' +
      '<span class="history-item__badge">' +
      escapeHtml(modeLabel) +
      '</span>' +
      (item.autoSubmitted
        ? '<span class="history-item__badge history-item__badge--auto">Auto-submitted</span>'
        : '') +
      (item.offline
        ? '<span class="offline-badge' +
          (item.pendingSync ? ' offline-badge--pending' : '') +
          '">' +
          (item.pendingSync ? 'Offline · pending sync' : 'Offline') +
          '</span>'
        : '') +
      '</div>' +
      '<h3 class="history-item__subject">' +
      escapeHtml(subjectName) +
      '</h3>' +
      '<p class="history-item__sub">' +
      escapeHtml(dateStr) +
      ' · ' +
      (item.totalQuestions || 0) +
      ' questions</p>' +
      '</div>' +
      '<div class="history-item__score">' +
      '<span class="history-item__pct' +
      scoreClass(pct) +
      '">' +
      pct +
      '%</span>' +
      '<span class="history-item__counts">' +
      (item.correct || 0) +
      ' of ' +
      (item.totalQuestions || 0) +
      '</span>' +
      '</div>' +
      '<a href="/results?session=' +
      encodeURIComponent(item._id) +
      '" class="btn btn-secondary btn-sm">View</a>' +
      '</li>'
    );
  }

  function renderList(items) {
    var list = document.querySelector('[data-history-list]');
    var empty = document.querySelector('[data-history-empty]');
    var pagination = document.querySelector('[data-history-pagination]');

    if (!list) return;

    if (items.length === 0) {
      list.innerHTML = '';
      if (empty) empty.hidden = false;
      if (pagination) pagination.hidden = true;
      return;
    }

    if (empty) empty.hidden = true;
    list.innerHTML = items.map(renderItem).join('');

    if (pagination) {
      var hasMultiple = state.pages > 1;
      pagination.hidden = !hasMultiple;
      var info = pagination.querySelector('[data-history-page-info]');
      if (info) {
        info.textContent = 'Page ' + state.page + ' of ' + state.pages;
      }
      var prev = pagination.querySelector('[data-history-prev]');
      var next = pagination.querySelector('[data-history-next]');
      if (prev) prev.disabled = state.page <= 1;
      if (next) next.disabled = state.page >= state.pages;
    }
  }

  async function loadPage() {
    showLoading();
    try {
      var data = await api.get('/api/exams/history', {
        page: state.page,
        limit: state.limit,
      });
      state.total = (data && data.length) || 0;
      renderList(Array.isArray(data) ? data : []);
      showContent();
    } catch (err) {
      showError(err.message || 'Unknown error');
    }
  }

  // Because api.get unwraps `data`, we need the raw response for meta.
  // Use a direct fetch for pagination metadata.
  async function loadOfflineSessions() {
    if (!window.MedPrep || !window.MedPrep.idb) return [];
    try {
      var all = await window.MedPrep.idb.getAllSessions();
      return all
        .filter(function (s) {
          return s.status !== 'in-progress';
        })
        .map(function (s) {
          var r = s.results || {};
          return {
            _id: s.sessionId,
            mode: s.mode,
            status: s.status,
            subject: s.subject,
            startedAt: s.startedAt,
            submittedAt: s.submittedAt,
            durationMinutes: s.durationMinutes,
            autoSubmitted: s.autoSubmitted || false,
            totalQuestions: (s.questions || []).length,
            correct: r.correct || 0,
            scorePercentage: r.scorePercentage || 0,
            offline: true,
            pendingSync: s.pendingSync === true,
          };
        })
        .sort(function (a, b) {
          return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
        });
    } catch (err) {
      console.warn('Could not load offline sessions:', err.message);
      return [];
    }
  }

  async function loadWithMeta() {
    showLoading();
    try {
      var items = [];
      var meta = { page: 1, pages: 1, total: 0 };

      // Load offline sessions (only on page 1)
      if (state.page === 1) {
        var offlineSessions = await loadOfflineSessions();
        items = items.concat(offlineSessions);
      }

      // Fetch API page if online
      if (!navigator.onLine) {
        if (items.length === 0) {
          renderList([]);
          showContent();
          return;
        }
        renderList(items);
        showContent();
        return;
      }

      var response = await fetch(
        '/api/exams/history?page=' + state.page + '&limit=' + state.limit,
        {
          headers: {
            Accept: 'application/json',
            'X-Anonymous-Id':
              (window.MedPrep.storage && window.MedPrep.storage.getAnonymousId
                ? window.MedPrep.storage.getAnonymousId()
                : '') || '',
          },
          credentials: 'same-origin',
        }
      );
      var json = await response.json();
      if (!response.ok) {
        throw new Error((json && json.error && json.error.message) || 'Request failed');
      }
      var apiItems = Array.isArray(json.data) ? json.data : [];
      items = items.concat(apiItems);
      meta = json.meta || { page: 1, pages: 1, total: apiItems.length };

      state.page = meta.page || 1;
      state.pages = meta.pages || 1;
      state.total = meta.total || apiItems.length;

      renderList(items);
      showContent();
    } catch (err) {
      // If offline and we still have local sessions, show them
      if (!navigator.onLine) {
        try {
          var fallbackItems = await loadOfflineSessions();
          if (fallbackItems.length > 0) {
            renderList(fallbackItems);
            showContent();
            return;
          }
        } catch {
          /* ignore */
        }
      }
      showError(err.message || 'Unknown error');
    }
  }

  function wirePagination() {
    var prev = document.querySelector('[data-history-prev]');
    var next = document.querySelector('[data-history-next]');
    if (prev) {
      prev.addEventListener('click', function () {
        if (state.page > 1) {
          state.page -= 1;
          loadWithMeta();
        }
      });
    }
    if (next) {
      next.addEventListener('click', function () {
        if (state.page < state.pages) {
          state.page += 1;
          loadWithMeta();
        }
      });
    }
  }

  function boot() {
    wirePagination();
    loadWithMeta();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
