/**
 * public/js/dashboard.js
 * ---------------------------------------------------------------------------
 * Learning dashboard. Fetches /api/dashboard and renders:
 *   - Streak card (current, longest, last active)
 *   - Totals (quizzes, questions, average score)
 *   - Weekly activity chart (last 7 days)
 *   - Top 5 most-missed topics with practise links
 *   - Recent 5 sessions with click-through to results
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function timeAgo(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var secs = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if (secs < 60) return 'just now';
    var mins = Math.floor(secs / 60);
    if (mins < 60) return mins + 'm ago';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    var days = Math.floor(hours / 24);
    if (days < 7) return days + 'd ago';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function capitalize(slug) {
    return String(slug || '')
      .split('-')
      .filter(Boolean)
      .map(function (w) {
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  function showLoading() {
    var l = document.querySelector('[data-dashboard-loading]');
    var e = document.querySelector('[data-dashboard-empty]');
    var c = document.querySelector('[data-dashboard-content]');
    if (l) l.hidden = false;
    if (e) e.hidden = true;
    if (c) c.hidden = true;
  }

  function showEmpty() {
    var l = document.querySelector('[data-dashboard-loading]');
    var e = document.querySelector('[data-dashboard-empty]');
    var c = document.querySelector('[data-dashboard-content]');
    if (l) l.hidden = true;
    if (e) e.hidden = false;
    if (c) c.hidden = true;
  }

  function showContent() {
    var l = document.querySelector('[data-dashboard-loading]');
    var e = document.querySelector('[data-dashboard-empty]');
    var c = document.querySelector('[data-dashboard-content]');
    if (l) l.hidden = true;
    if (e) e.hidden = true;
    if (c) c.hidden = false;
  }

  function showError(message) {
    var l = document.querySelector('[data-dashboard-loading]');
    if (!l) return;
    l.hidden = false;
    l.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load dashboard</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '<p style="margin-top:1rem;">' +
      '<button type="button" class="btn btn-primary" data-retry>Retry</button>' +
      '</p>' +
      '</div>';
    var btn = l.querySelector('[data-retry]');
    if (btn) btn.addEventListener('click', loadDashboard);
  }

  // ---------- streak card ----------

  function renderStreak(streak) {
    var card = document.querySelector('[data-streak-card]');
    var currentEl = document.querySelector('[data-streak-current]');
    var labelEl = document.querySelector('[data-streak-label]');
    var longestEl = document.querySelector('[data-streak-longest]');
    var lastEl = document.querySelector('[data-streak-last]');
    if (!card) return;

    var current = streak.current || 0;
    var longest = streak.longest || 0;

    if (currentEl) currentEl.textContent = String(current);
    if (labelEl) {
      labelEl.textContent = current === 1 ? 'day streak' : 'day streak';
    }
    if (longestEl) {
      longestEl.textContent = 'Best: ' + longest + ' day' + (longest === 1 ? '' : 's');
    }
    if (lastEl) {
      lastEl.textContent = streak.lastActiveDate
        ? 'Last: ' + timeAgo(streak.lastActiveDate)
        : 'No sessions yet';
    }

    card.setAttribute('data-zero', current === 0 ? '1' : '0');
    card.setAttribute('data-celebrate', current >= 7 ? '1' : '0');
  }

  // ---------- totals ----------

  function renderTotals(totals) {
    var q = document.querySelector('[data-total-quizzes]');
    var qs = document.querySelector('[data-total-questions]');
    var avg = document.querySelector('[data-total-avg]');
    if (q) q.textContent = String(totals.quizzes || 0);
    if (qs) qs.textContent = String(totals.questions || 0);
    if (avg) avg.textContent = Math.round(totals.avgScore || 0) + '%';
  }

  // ---------- weekly chart ----------

  function renderWeekly(weekly) {
    var container = document.querySelector('[data-week-chart]');
    var summaryEl = document.querySelector('[data-week-summary]');
    if (!container || !Array.isArray(weekly)) return;

    var maxQuizzes = weekly.reduce(function (m, d) {
      return Math.max(m, d.quizzes || 0);
    }, 0);

    var totalQuizzes = weekly.reduce(function (s, d) {
      return s + (d.quizzes || 0);
    }, 0);

    if (summaryEl) {
      summaryEl.textContent =
        totalQuizzes === 0
          ? 'No activity in the last 7 days'
          : totalQuizzes + ' quiz' + (totalQuizzes === 1 ? '' : 'zes') + ' this week';
    }

    var todayKey = new Date().toISOString().slice(0, 10);

    container.innerHTML = weekly
      .map(function (day) {
        var quizzes = day.quizzes || 0;
        var pct = maxQuizzes > 0 ? Math.max(6, Math.round((quizzes / maxQuizzes) * 100)) : 0;
        var isToday = day.date === todayKey;
        var isZero = quizzes === 0;

        return (
          '<div class="week-bar' +
          (isToday ? ' week-bar--today' : '') +
          '" title="' +
          escapeHtml(day.date) +
          ' — ' +
          quizzes +
          ' quizzes, ' +
          (day.questions || 0) +
          ' questions">' +
          '<div class="week-bar__track">' +
          '<div class="week-bar__fill' +
          (isZero ? ' week-bar__fill--empty' : '') +
          '" style="height:' +
          (isZero ? '2' : pct) +
          '%">' +
          (quizzes > 0 ? '<span class="week-bar__count">' + quizzes + '</span>' : '') +
          '</div>' +
          '</div>' +
          '<span class="week-bar__label">' +
          escapeHtml(day.label || '') +
          '</span>' +
          '</div>'
        );
      })
      .join('');
  }

  // ---------- missed topics ----------

  function renderMissed(topMissed) {
    var list = document.querySelector('[data-missed-list]');
    if (!list) return;

    if (!Array.isArray(topMissed) || topMissed.length === 0) {
      list.innerHTML =
        '<li class="missed-item" style="border-left-color:var(--color-success);grid-template-columns:1fr;">' +
        '<div class="missed-item__body">' +
        '<p class="missed-item__title">No missed questions yet 🎉</p>' +
        '<p class="missed-item__subject">Keep up the great work — all questions have been answered correctly.</p>' +
        '</div>' +
        '</li>';
      return;
    }

    list.innerHTML = topMissed
      .map(function (item, index) {
        var practiseHref = '/quiz?subject=' + encodeURIComponent(item.subjectSlug || '');
        if (item.topicSlug) {
          practiseHref += '&topic=' + encodeURIComponent(item.topicSlug);
        }
        var subjectLabel = item.subjectName || capitalize(item.subjectSlug || '');
        return (
          '<li class="missed-item">' +
          '<span class="missed-item__rank">' +
          (index + 1) +
          '</span>' +
          '<div class="missed-item__body">' +
          '<p class="missed-item__title">' +
          escapeHtml(item.topicName || 'Unknown topic') +
          '</p>' +
          '<p class="missed-item__subject">' +
          escapeHtml(subjectLabel) +
          '</p>' +
          '</div>' +
          '<span class="missed-item__count">' +
          item.timesWrong +
          '×</span>' +
          '<a class="missed-item__cta" href="' +
          practiseHref +
          '">Practise →</a>' +
          '</li>'
        );
      })
      .join('');
  }

  // ---------- recent sessions ----------

  function scoreClass(pct) {
    if (pct < 50) return ' recent-item__score--very-low';
    if (pct < 70) return ' recent-item__score--low';
    return '';
  }

  function renderRecent(recent) {
    var list = document.querySelector('[data-recent-list]');
    if (!list) return;

    if (!Array.isArray(recent) || recent.length === 0) {
      list.innerHTML =
        '<li class="recent-item" style="grid-template-columns:1fr;">' +
        '<div class="recent-item__body">' +
        '<p class="recent-item__title">No sessions yet</p>' +
        '<p class="recent-item__when">Start your first quiz to see it here.</p>' +
        '</div>' +
        '</li>';
      return;
    }

    list.innerHTML = recent
      .map(function (s) {
        var pct = Math.round(s.scorePercentage || 0);
        var subjectName = s.subject && s.subject.name ? s.subject.name : 'General';
        var modeLabel = s.mode === 'exam' ? 'Exam' : 'Practice';
        var href = '/results?session=' + encodeURIComponent(s.sessionId);
        return (
          '<li>' +
          '<a class="recent-item" href="' +
          href +
          '">' +
          '<div class="recent-item__body">' +
          '<div class="recent-item__meta">' +
          '<span class="recent-item__badge">' +
          escapeHtml(modeLabel) +
          '</span>' +
          (s.isOffline ? '<span class="recent-item__offline">Offline</span>' : '') +
          '</div>' +
          '<p class="recent-item__title">' +
          escapeHtml(subjectName) +
          '</p>' +
          '</div>' +
          '<span class="recent-item__when">' +
          escapeHtml(timeAgo(s.submittedAt)) +
          '</span>' +
          '<span class="recent-item__score' +
          scoreClass(pct) +
          '">' +
          pct +
          '%</span>' +
          '</a>' +
          '</li>'
        );
      })
      .join('');
  }

  // ---------- load ----------

  async function loadDashboard() {
    showLoading();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showError('You are offline. Reconnect to view your dashboard.');
      return;
    }

    try {
      var data = await api.get('/api/dashboard');
      if (!data || !data.totals) {
        showError('Unexpected response from server.');
        return;
      }

      if (data.totals.quizzes === 0) {
        showEmpty();
        return;
      }

      renderStreak(data.streak || { current: 0, longest: 0 });
      renderTotals(data.totals || {});
      renderWeekly(data.weekly || []);
      renderMissed(data.topMissed || []);
      renderRecent(data.recent || []);

      // Render achievements grid + check for newly unlocked badges
      if (window.MedPrep && window.MedPrep.achievementsUI) {
        try {
          window.MedPrep.achievementsUI.render(
            '[data-achievements-grid]',
            data,
            {}
          );
          window.MedPrep.achievementsUI.watch(data, {});
        } catch (achErr) {
          console.warn('[dashboard] achievements failed:', achErr.message);
        }
      }

      showContent();
    } catch (err) {
      showError(err.message || 'Unknown error');
    }
  }

  function boot() {
    loadDashboard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

