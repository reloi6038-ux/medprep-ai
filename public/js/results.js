/**
 * public/js/results.js
 * ---------------------------------------------------------------------------
 * Dedicated results page logic. Reads the session ID from either:
 *   - /results/:id   (path segment)
 *   - /results?session=:id  (query param)
 *
 * Fetches GET /api/exams/:id/results and renders:
 *   - Session header (mode, subject, date, auto-submit indicator)
 *   - Score ring (animated SVG donut)
 *   - Summary stats (correct / incorrect / unanswered)
 *   - Per-topic performance bars
 *   - Recommended revision chips
 *   - Question-by-question review with explanations
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  // Radius of the score ring in results.html is 52. Circumference = 2πr.
  var RING_CIRCUMFERENCE = 2 * Math.PI * 52;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSessionId() {
    // Path: /results/:id
    var parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'results') {
      return decodeURIComponent(parts[1]);
    }
    // Query: ?session=:id
    var params = new URLSearchParams(window.location.search);
    return params.get('session') || '';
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

  function formatDuration(seconds) {
    var s = Math.max(0, Math.floor(Number(seconds) || 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    if (mins < 60) {
      return mins + ':' + String(secs).padStart(2, '0');
    }
    var hours = Math.floor(mins / 60);
    var remMins = mins % 60;
    return hours + ':' + String(remMins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function showLoading() {
    var loading = document.querySelector('[data-results-loading]');
    var content = document.querySelector('[data-results-content]');
    if (loading) loading.hidden = false;
    if (content) content.hidden = true;
  }

  function showContent() {
    var loading = document.querySelector('[data-results-loading]');
    var content = document.querySelector('[data-results-content]');
    if (loading) loading.hidden = true;
    if (content) content.hidden = false;
  }

  function showError(title, message) {
    var loading = document.querySelector('[data-results-loading]');
    if (loading) {
      loading.hidden = false;
      loading.innerHTML =
        '<div class="empty-state">' +
        '<h2 class="empty-state__title">' +
        escapeHtml(title) +
        '</h2>' +
        '<p class="empty-state__body">' +
        escapeHtml(message) +
        '</p>' +
        '<p style="margin-top:1rem;">' +
        '<a href="/subjects" class="btn btn-primary">Back to subjects</a>' +
        '</p>' +
        '</div>';
    }
  }

  // ---------- render: header ----------

  function renderHeader(results) {
    var session = results.session || {};
    var summary = results.summary || {};

    var modeEl = document.querySelector('[data-session-mode]');
    if (modeEl) modeEl.textContent = session.mode === 'exam' ? 'Exam' : 'Practice';

    var subjectEl = document.querySelector('[data-session-subject]');
    if (subjectEl && session.subject) {
      subjectEl.textContent = ' · ' + (session.subject.name || '');
    }

    var autoEl = document.querySelector('[data-session-auto]');
    if (autoEl) {
      if (session.autoSubmitted) autoEl.classList.remove('is-hidden');
      else autoEl.classList.add('is-hidden');
    }

    var titleEl = document.querySelector('[data-session-title]');
    if (titleEl) {
      titleEl.textContent =
        (session.mode === 'exam' ? 'Exam' : 'Practice') +
        ' results' +
        (session.subject && session.subject.name ? ' — ' + session.subject.name : '');
    }

    var summaryEl = document.querySelector('[data-session-summary]');
    if (summaryEl) {
      var parts = [];
      parts.push((summary.total || 0) + ' questions');
      parts.push('Time used: ' + formatDuration(summary.timeUsedSeconds || 0));
      if (session.autoSubmitted) parts.push('Auto-submitted on expiry');
      summaryEl.textContent = parts.join(' · ');
    }

    var dateEl = document.querySelector('[data-session-date]');
    if (dateEl) dateEl.textContent = formatDate(session.submittedAt || session.startedAt);

    document.title =
      'Results — ' +
      (session.subject && session.subject.name ? session.subject.name + ' — ' : '') +
      'MedPrep AI';
  }

  // ---------- render: score ring + stats ----------

  function renderScore(results) {
    var summary = results.summary || {};
    var pct = Math.round(summary.scorePercentage || 0);

    var valueEl = document.querySelector('[data-results-score-value]');
    if (valueEl) valueEl.textContent = pct + '%';

    var ring = document.querySelector('[data-results-ring]');
    if (ring) {
      // Set initial state (hidden ring)
      ring.style.strokeDasharray = String(RING_CIRCUMFERENCE);
      ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      // Animate to final state on next frame
      window.requestAnimationFrame(function () {
        ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - pct / 100));
      });
    }

    var correctEl = document.querySelector('[data-results-correct]');
    if (correctEl) correctEl.textContent = String(summary.correct || 0);
    var incorrectEl = document.querySelector('[data-results-incorrect]');
    if (incorrectEl) incorrectEl.textContent = String(summary.incorrect || 0);
    var unansweredEl = document.querySelector('[data-results-unanswered]');
    if (unansweredEl) unansweredEl.textContent = String(summary.unanswered || 0);
  }

  // ---------- render: topic bars ----------

  function renderTopicBars(results) {
    var container = document.querySelector('[data-results-topic-bars]');
    if (!container) return;

    var topics = Array.isArray(results.byTopic) ? results.byTopic : [];
    if (topics.length === 0) {
      container.innerHTML =
        '<p class="recommendations-empty">No topic breakdown available.</p>';
      return;
    }

    container.innerHTML = topics
      .map(function (t) {
        var pct = Math.round(t.percentage || 0);
        var low = pct < 60;
        return (
          '<div class="topic-bar">' +
          '<div class="topic-bar__header">' +
          '<span class="topic-bar__name">' +
          escapeHtml(t.topicName || 'Unknown') +
          '</span>' +
          '<span class="topic-bar__pct">' +
          pct +
          '%</span>' +
          '</div>' +
          '<div class="topic-bar__track">' +
          '<div class="topic-bar__fill' +
          (low ? ' topic-bar__fill--low' : '') +
          '" data-topic-fill="' +
          pct +
          '" style="width:0%"></div>' +
          '</div>' +
          '<div class="topic-bar__counts">' +
          (t.correct || 0) +
          ' of ' +
          (t.total || 0) +
          ' correct</div>' +
          '</div>'
        );
      })
      .join('');

    // Animate the fills
    var fills = container.querySelectorAll('[data-topic-fill]');
    window.requestAnimationFrame(function () {
      fills.forEach(function (el) {
        var pct = el.getAttribute('data-topic-fill');
        if (pct) el.style.width = pct + '%';
      });
    });
  }

  // ---------- render: recommendations ----------

  function renderRecommendations(results) {
    var container = document.querySelector('[data-results-recommendations]');
    if (!container) return;

    var topics = Array.isArray(results.recommendedTopics) ? results.recommendedTopics : [];
    if (topics.length === 0) {
      container.innerHTML =
        '<p class="recommendations-empty">Great work — no weak topics detected.</p>';
      return;
    }

    container.innerHTML = topics
      .map(function (name) {
        return (
          '<span class="recommendation">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M12 9v4M12 17h.01" />' +
          '<path d="M10.3 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z" />' +
          '</svg>' +
          escapeHtml(name) +
          '</span>'
        );
      })
      .join('');
  }

  // ---------- render: question review ----------

  function renderReviewOption(opt, question) {
    var isCorrect = opt.label === question.correctOption;
    var isSelected = opt.label === question.selected;

    var classes = 'review-option';
    if (isCorrect) classes += ' review-option--correct';
    if (isSelected && !isCorrect) classes += ' review-option--incorrect';

    var indicator = '';
    if (isCorrect && isSelected) indicator = '✓ Your answer';
    else if (isCorrect) indicator = '✓ Correct answer';
    else if (isSelected) indicator = '✗ Your answer';

    return (
      '<li class="' +
      classes +
      '">' +
      '<span class="review-option__letter">' +
      escapeHtml(opt.label) +
      '</span>' +
      '<span class="review-option__text">' +
      escapeHtml(opt.text) +
      '</span>' +
      (indicator
        ? '<span class="review-option__indicator">' + escapeHtml(indicator) + '</span>'
        : '') +
      '</li>'
    );
  }

  function renderQuestionReview(q, index) {
    var isCorrect = Boolean(q.correct);
    var isUnanswered = q.selected === null || q.selected === undefined;
    var status = isCorrect ? 'correct' : isUnanswered ? 'unanswered' : 'incorrect';
    var statusLabel = isCorrect ? 'Correct' : isUnanswered ? 'Unanswered' : 'Incorrect';

    var subjectName = q.subject && q.subject.name ? q.subject.name : '';
    var topicName = q.topic && q.topic.name ? q.topic.name : '';
    var meta = [subjectName, topicName].filter(Boolean).join(' · ');

    var optionsHtml = (q.options || [])
      .map(function (opt) {
        return renderReviewOption(opt, q);
      })
      .join('');

    return (
      '<article class="review-card review-card--' +
      status +
      '">' +
      '<header class="review-card__header">' +
      '<span class="review-card__number">Q' +
      (index + 1) +
      '</span>' +
      '<span class="review-card__status review-card__status--' +
      status +
      '">' +
      statusLabel +
      '</span>' +
      (meta ? '<span class="review-card__meta">' + escapeHtml(meta) + '</span>' : '') +
      '</header>' +
      '<p class="review-card__stem">' +
      escapeHtml(q.stem || '') +
      '</p>' +
      '<ul class="review-options">' +
      optionsHtml +
      '</ul>' +
      '<div class="review-card__explanation">' +
      '<strong>Explanation</strong>' +
      '<p>' +
      escapeHtml(q.explanation || 'No explanation available.') +
      '</p>' +
      '</div>' +
      '</article>'
    );
  }

  function renderReview(results) {
    var container = document.querySelector('[data-results-review]');
    if (!container) return;

    var questions = Array.isArray(results.questions) ? results.questions : [];
    if (questions.length === 0) {
      container.innerHTML =
        '<p class="recommendations-empty">No question review available.</p>';
      return;
    }

    container.innerHTML = questions
      .map(function (q, i) {
        return renderQuestionReview(q, i);
      })
      .join('');
  }

  // ---------- try-again link ----------

  function wireTryAgain(results) {
    var link = document.querySelector('[data-results-try-again]');
    if (!link) return;
    var session = results.session || {};
    if (session.subject && session.subject.slug) {
      link.href = '/quiz?subject=' + encodeURIComponent(session.subject.slug);
    } else {
      link.href = '/subjects';
    }
  }

  // ---------- load ----------

  async function load() {
    var sessionId = getSessionId();
    if (!sessionId) {
      showError(
        'No session specified',
        'Open a quiz result from your history to see the full breakdown.'
      );
      return;
    }

    // Offline session — load from IDB
    if (sessionId.indexOf('offline-') === 0) {
      try {
        if (!window.MedPrep || !window.MedPrep.idb) {
          showError('Offline support unavailable', 'This browser does not support offline storage.');
          return;
        }
        var session = await window.MedPrep.idb.getSession(sessionId);
        if (!session || !session.results) {
          showError('Results not available', 'This offline session has no stored results.');
          return;
        }
        var offlineResults = session.results;
        renderHeader(offlineResults);
        renderScore(offlineResults);
        renderTopicBars(offlineResults);
        renderRecommendations(offlineResults);
        renderReview(offlineResults);
        wireTryAgain(offlineResults);
        showContent();
      } catch (err) {
        showError('Could not load offline results', (err && err.message) || 'Unknown error');
      }
      return;
    }

    try {
      var results = await api.get('/api/exams/' + encodeURIComponent(sessionId) + '/results');
      renderHeader(results);
      renderScore(results);
      renderTopicBars(results);
      renderRecommendations(results);
      renderReview(results);
      wireTryAgain(results);
      showContent();
    } catch (err) {
      if (err && err.status === 404) {
        showError(
          'Results not found',
          'This session does not exist. It may have been removed.'
        );
      } else if (err && err.status === 409) {
        showError(
          'Results not ready',
          'This quiz has not been submitted yet. Finish it before viewing results.'
        );
      } else {
        showError(
          'Could not load results',
          (err && err.message) || 'Something went wrong.'
        );
      }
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

