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


  // ---------- Export CSV (Phase 26.17) ----------

  async function collectAllSessionsForExport() {
    var items = [];

    // 1. Offline sessions from IDB
    try {
      if (window.MedPrep && window.MedPrep.idb) {
        var offline = await window.MedPrep.idb.getAllSessions();
        if (Array.isArray(offline)) {
          offline
            .filter(function (s) {
              return s.status !== 'in-progress';
            })
            .forEach(function (s) {
              var r = s.results || {};
              items.push({
                date: s.submittedAt || s.startedAt || '',
                mode: s.mode === 'exam' ? 'Exam' : 'Practice',
                subject:
                  (s.subject && s.subject.name) ||
                  (s.subject && s.subject.slug) ||
                  'General',
                topicSlug:
                  (s.topic && s.topic.slug) || '',
                questions: (s.questions || []).length,
                correct: r.correct || 0,
                incorrect: r.incorrect || 0,
                unanswered: r.unanswered || 0,
                score: Math.round(r.scorePercentage || 0),
                offline: true,
                source: 'offline',
              });
            });
        }
      }
    } catch (err) {
      console.warn('[export] offline fetch failed:', err.message);
    }

    // 2. Online sessions from API (fetch all pages)
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        var anonId =
          (window.MedPrep &&
            window.MedPrep.storage &&
            window.MedPrep.storage.getAnonymousId &&
            window.MedPrep.storage.getAnonymousId()) ||
          '';
        var page = 1;
        var maxPages = 10; // safety cap
        while (page <= maxPages) {
          var response = await fetch(
            '/api/exams/history?page=' + page + '&limit=100',
            {
              headers: {
                Accept: 'application/json',
                'X-Anonymous-Id': anonId,
              },
              credentials: 'same-origin',
            }
          );
          if (!response.ok) break;
          var json = await response.json();
          var batch = Array.isArray(json.data) ? json.data : [];
          batch.forEach(function (s) {
            var date = s.submittedAt || s.startedAt || '';
            items.push({
              date: date,
              mode: s.mode === 'exam' ? 'Exam' : 'Practice',
              subject: (s.subject && s.subject.name) || 'General',
              topicSlug: '',
              questions: s.totalQuestions || 0,
              correct: s.correct || 0,
              incorrect:
                (s.totalQuestions || 0) - (s.correct || 0),
              unanswered: 0,
              score: Math.round(s.scorePercentage || 0),
              offline: false,
              source: 'online',
            });
          });
          var meta = json.meta || {};
          if (!meta.pages || page >= meta.pages) break;
          page += 1;
        }
      } catch (err) {
        console.warn('[export] API fetch failed:', err.message);
      }
    }

    // Sort by date descending
    items.sort(function (a, b) {
      return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
    });

    return items;
  }

  function formatDateForCsv(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    // ISO 8601 without milliseconds — universally parseable
    return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function wireExport() {
    var btn = document.querySelector('[data-export-csv]');
    if (!btn) return;

    btn.addEventListener('click', async function () {
      var originalLabel = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = 'Exporting…';

      try {
        var items = await collectAllSessionsForExport();
        if (items.length === 0) {
          if (window.MedPrep && window.MedPrep.toast) {
            window.MedPrep.toast.warning('No sessions to export yet');
          }
          return;
        }

        var rows = items.map(function (s) {
          return {
            date: formatDateForCsv(s.date),
            mode: s.mode,
            subject: s.subject,
            questions: s.questions,
            correct: s.correct,
            incorrect: s.incorrect,
            unanswered: s.unanswered,
            score: s.score,
            source: s.source,
          };
        });

        var columns = [
          { key: 'date', label: 'Date' },
          { key: 'mode', label: 'Mode' },
          { key: 'subject', label: 'Subject' },
          { key: 'questions', label: 'Questions' },
          { key: 'correct', label: 'Correct' },
          { key: 'incorrect', label: 'Incorrect' },
          { key: 'unanswered', label: 'Unanswered' },
          { key: 'score', label: 'Score %' },
          { key: 'source', label: 'Source' },
        ];

        var filename =
          'medprep-history-' +
          new Date().toISOString().slice(0, 10) +
          '.csv';

        if (window.MedPrep && window.MedPrep.csv) {
          window.MedPrep.csv.download(filename, rows, columns);
        } else {
          if (window.MedPrep && window.MedPrep.toast) {
            window.MedPrep.toast.error('CSV module not loaded');
          }
        }

        if (window.MedPrep && window.MedPrep.toast) {
          window.MedPrep.toast.success(
            'Exported ' + rows.length + ' session' + (rows.length === 1 ? '' : 's')
          );
        }
      } catch (err) {
        console.warn('[export] Failed:', err);
        if (window.MedPrep && window.MedPrep.toast) {
          window.MedPrep.toast.error(
            'Export failed: ' + ((err && err.message) || 'unknown error')
          );
        }
      } finally {
        btn.disabled = false;
        btn.innerHTML = originalLabel;
      }
    });
  }

  function boot() {
    wirePagination();
    wireExport();
    loadWithMeta();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

