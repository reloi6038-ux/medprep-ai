/**
 * public/js/play.js
 * ---------------------------------------------------------------------------
 * Quiz play screen logic (Phase 19 + Phase 20).
 *
 * Features:
 *   - Loads session via GET /api/exams/:id, renders one question per page
 *   - Prev/Next navigation + direct jump via numbered nav panel
 *   - Answer autosave via PUT /api/exams/:id/answer
 *   - Flag-for-review toggle (also autosaved)
 *   - Timer (exam mode only):
 *       · Computed from serverNow / endsAt on load — drift-resistant
 *       · Warning level at 5 min (amber) and 1 min (red)
 *       · Auto-submit on expiry
 *       · Handles visibilitychange so backgrounded tabs catch up
 *   - Current question index persisted in localStorage per session
 *   - Submit with confirmation (mentions unanswered count if any)
 *   - Results overlay with auto-submitted indicator
 *
 * Depends on: storage.js, api.js, timer.js, chrome.js (loaded before this).
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;
  var timer = MedPrep.timer;

  var state = {
    sessionId: null,
    session: null,
    questions: [],
    answers: {},
    currentIndex: 0,
    submitted: false,
    timer: {
      initialRemainingMs: 0,
      clientStartMs: 0,
      intervalId: null,
      warningLevel: 'normal',
    },
  };

  // ---------- escaping ----------

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- query string ----------

  function parseQuery() {
    var params = new URLSearchParams(window.location.search);
    return { session: params.get('session') || '' };
  }

  // ---------- persistence (current question index) ----------

  function indexKey() {
    return 'medprep.play.' + state.sessionId + '.index';
  }

  function saveCurrentIndex() {
    try {
      window.localStorage.setItem(indexKey(), String(state.currentIndex));
    } catch {
      /* ignore quota / privacy errors */
    }
  }

  function loadCurrentIndex() {
    try {
      var raw = window.localStorage.getItem(indexKey());
      if (raw === null) return 0;
      var num = parseInt(raw, 10);
      if (!Number.isFinite(num) || num < 0) return 0;
      if (num >= state.questions.length) return 0;
      return num;
    } catch {
      return 0;
    }
  }

  function clearCurrentIndex() {
    try {
      window.localStorage.removeItem(indexKey());
    } catch {
      /* ignore */
    }
  }

  // ---------- toast ----------

  function showToast(message, type) {
    if (window.MedPrep && window.MedPrep.toast) {
      window.MedPrep.toast.show({
        type: type || 'info',
        message: message,
      });
    }
  }

  // ---------- error display ----------

  function showFullError(title, message) {
    var view = document.querySelector('[data-play-view]');
    if (!view) return;
    view.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">' +
      escapeHtml(title) +
      '</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '<p style="margin-top: 1rem;">' +
      '<a href="/subjects" class="btn btn-primary">Back to subjects</a>' +
      '</p>' +
      '</div>';
  }

  // ---------- header ----------

  function renderHeader() {
    var s = state.session;

    var modeEl = document.querySelector('[data-play-mode]');
    if (modeEl) modeEl.textContent = s.mode === 'exam' ? 'Exam' : 'Practice';

    var subjectEl = document.querySelector('[data-play-subject]');
    if (subjectEl && s.subject) {
      subjectEl.textContent = ' · ' + (s.subject.name || '');
    }

    var bc = document.querySelector('[data-breadcrumb-subject]');
    if (bc && s.subject && s.subject.slug) {
      bc.innerHTML =
        '<a href="/subjects/' +
        encodeURIComponent(s.subject.slug) +
        '">' +
        escapeHtml(s.subject.name || s.subject.slug) +
        '</a>';
    }

    var totalEl = document.querySelector('[data-play-total]');
    if (totalEl) totalEl.textContent = String(state.questions.length);

    document.title =
      (s.mode === 'exam' ? 'Exam' : 'Practice') +
      ' — ' +
      (s.subject && s.subject.name ? s.subject.name + ' — ' : '') +
      'MedPrep AI';
  }

  // ---------- question rendering ----------

  function renderQuestion() {
    var q = state.questions[state.currentIndex];
    if (!q) return;

    // Update guideline badge in the question-card header
    var metaEl = document.querySelector('[data-question-meta]');
    if (metaEl) {
      metaEl.innerHTML = '';
      if (q.guideline) {
        var g = document.createElement('span');
        g.className = 'guideline-badge';
        g.title = 'Guideline: ' + q.guideline;
        g.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>' +
          '<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' +
          '</svg>' +
          '<span>' +
          escapeHtml(q.guideline) +
          '</span>';
        metaEl.appendChild(g);
      }
    }

    var posEl = document.querySelector('[data-play-position]');
    if (posEl) posEl.textContent = String(state.currentIndex + 1);

    var stemEl = document.querySelector('[data-question-stem]');
    if (stemEl) stemEl.textContent = q.stem;

    var optionsEl = document.querySelector('[data-question-options]');
    if (optionsEl) {
      var current = state.answers[q._id] || { selected: null };
      var radioName = 'answer-' + q._id;
      optionsEl.innerHTML = q.options
        .map(function (opt) {
          var checked = current.selected === opt.label ? 'checked' : '';
          return (
            '<li class="question-option">' +
            '<label class="question-option__label">' +
            '<input type="radio" name="' +
            escapeHtml(radioName) +
            '" value="' +
            escapeHtml(opt.label) +
            '" ' +
            checked +
            ' data-option-input />' +
            '<span class="question-option__letter">' +
            escapeHtml(opt.label) +
            '</span>' +
            '<span class="question-option__text">' +
            escapeHtml(opt.text) +
            '</span>' +
            '</label>' +
            '</li>'
          );
        })
        .join('');

      optionsEl.querySelectorAll('[data-option-input]').forEach(function (input) {
        input.addEventListener('change', function (event) {
          saveAnswer(q._id, event.target.value);
        });
      });
    }

    // Controls
    var isFirst = state.currentIndex === 0;
    var isLast = state.currentIndex === state.questions.length - 1;

    var prevBtn = document.querySelector('[data-prev]');
    var nextBtn = document.querySelector('[data-next]');
    var submitBtn = document.querySelector('[data-submit-quiz]');

    if (prevBtn) prevBtn.disabled = isFirst;
    if (nextBtn) nextBtn.hidden = isLast;
    if (submitBtn) submitBtn.hidden = !isLast;

    // Progress bar
    var bar = document.querySelector('[data-play-progress] .play-progress__bar');
    if (bar) {
      var pct = ((state.currentIndex + 1) / state.questions.length) * 100;
      bar.style.width = pct + '%';
    }

    updateNavPanel();
    updateFlagButton();
  }

  // ---------- answer autosave ----------

  async function saveAnswer(questionId, selected) {
    if (!state.answers[questionId]) state.answers[questionId] = {};
    state.answers[questionId].selected = selected;
    updateNavPanel();

    try {
      await api.put('/api/exams/' + encodeURIComponent(state.sessionId) + '/answer', {
        questionId: questionId,
        selected: selected,
      });
    } catch (err) {
      console.warn('Answer autosave failed:', err.message);
      if (err && err.code === 'EXAM_EXPIRED') {
        stopTimer();
        handleTimerExpired();
      }
    }
  }

  // ---------- navigation ----------

  function nextQuestion() {
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex += 1;
      saveCurrentIndex();
      renderQuestion();
    }
  }

  function prevQuestion() {
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      saveCurrentIndex();
      renderQuestion();
    }
  }

  function gotoQuestion(index) {
    if (index >= 0 && index < state.questions.length) {
      state.currentIndex = index;
      saveCurrentIndex();
      renderQuestion();
    }
  }

  // ---------- navigation panel ----------

  function updateNavPanel() {
    var grid = document.querySelector('[data-nav-grid]');
    var panel = document.querySelector('[data-nav-panel]');
    if (!grid || !panel) return;

    if (state.questions.length <= 1) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;

    var html = state.questions
      .map(function (q, i) {
        var ans = state.answers[q._id] || {};
        var classes = ['nav-btn'];
        if (i === state.currentIndex) classes.push('nav-btn--current');
        if (ans.selected) classes.push('nav-btn--answered');
        if (ans.flagged) classes.push('nav-btn--flagged');

        var statusParts = [];
        statusParts.push(ans.selected ? 'answered' : 'unanswered');
        if (ans.flagged) statusParts.push('flagged');
        if (i === state.currentIndex) statusParts.push('current');

        return (
          '<button type="button" class="' +
          classes.join(' ') +
          '" ' +
          'data-nav-index="' +
          i +
          '" ' +
          'aria-label="Question ' +
          (i + 1) +
          ' — ' +
          statusParts.join(', ') +
          '" ' +
          'aria-current="' +
          (i === state.currentIndex ? 'true' : 'false') +
          '">' +
          (i + 1) +
          '</button>'
        );
      })
      .join('');

    grid.innerHTML = html;

    if (!grid.dataset.wired) {
      grid.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-nav-index]');
        if (!btn) return;
        var idx = parseInt(btn.getAttribute('data-nav-index'), 10);
        if (Number.isFinite(idx)) gotoQuestion(idx);
      });
      grid.dataset.wired = '1';
    }
  }

  // ---------- flag button ----------

  function setupFlagButton() {
    var btn = document.querySelector('[data-flag-btn]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var q = state.questions[state.currentIndex];
      if (!q) return;
      if (!state.answers[q._id]) state.answers[q._id] = {};
      var newValue = !state.answers[q._id].flagged;
      state.answers[q._id].flagged = newValue;
      updateFlagButton();
      updateNavPanel();

      api
        .put('/api/exams/' + encodeURIComponent(state.sessionId) + '/answer', {
          questionId: q._id,
          flagged: newValue,
        })
        .catch(function (err) {
          console.warn('Flag save failed:', err.message);
          if (err && err.code === 'EXAM_EXPIRED') {
            stopTimer();
            handleTimerExpired();
          }
        });
    });
  }

  function updateFlagButton() {
    var btn = document.querySelector('[data-flag-btn]');
    var label = document.querySelector('[data-flag-label]');
    if (!btn) return;

    var q = state.questions[state.currentIndex];
    if (!q) return;

    var ans = state.answers[q._id] || {};
    var flagged = Boolean(ans.flagged);

    btn.setAttribute('aria-pressed', flagged ? 'true' : 'false');
    btn.classList.toggle('flag-btn--active', flagged);
    if (label) {
      label.textContent = flagged ? 'Flagged — click to unflag' : 'Flag for review';
    }
  }

  // ---------- timer ----------

  function startTimer() {
    var s = state.session;
    if (!s || s.mode !== 'exam' || !s.endsAt) return;

    // Unhide the timer container
    var timerContainer = document.querySelector('[data-play-timer]');
    if (timerContainer) timerContainer.hidden = false;

    // Compute authoritative remaining time from the server's values
    var remainingMs = timer.getRemainingMs(s.endsAt, s.serverNow);
    state.timer.initialRemainingMs = remainingMs;
    state.timer.clientStartMs = Date.now();
    state.timer.warningLevel = 'normal';

    // If already expired on load (edge case — server should have finalized),
    // trigger the expiry path immediately.
    if (remainingMs <= 0) {
      tickTimer();
      return;
    }

    updateTimerDisplay(remainingMs);
    applyTimerWarning(timer.getWarningLevel(remainingMs));
    state.timer.warningLevel = timer.getWarningLevel(remainingMs);

    state.timer.intervalId = window.setInterval(tickTimer, 1000);
  }

  function stopTimer() {
    if (state.timer.intervalId !== null) {
      window.clearInterval(state.timer.intervalId);
      state.timer.intervalId = null;
    }
  }

  function tickTimer() {
    var elapsed = Date.now() - state.timer.clientStartMs;
    var remaining = Math.max(0, state.timer.initialRemainingMs - elapsed);

    updateTimerDisplay(remaining);

    var level = timer.getWarningLevel(remaining);
    if (level !== state.timer.warningLevel) {
      state.timer.warningLevel = level;
      applyTimerWarning(level);
    }

    if (remaining <= 0) {
      stopTimer();
      handleTimerExpired();
    }
  }

  function updateTimerDisplay(remainingMs) {
    var valueEl = document.querySelector('[data-timer-value]');
    if (!valueEl) return;
    var seconds = Math.ceil(remainingMs / 1000);
    valueEl.textContent = timer.formatSeconds(seconds);
  }

  function applyTimerWarning(level) {
    var container = document.querySelector('[data-play-timer]');
    if (!container) return;
    container.classList.remove(
      'play-header__timer--warning',
      'play-header__timer--danger',
      'play-header__timer--expired'
    );
    if (level === 'warning') container.classList.add('play-header__timer--warning');
    if (level === 'danger') container.classList.add('play-header__timer--danger');
    if (level === 'expired') container.classList.add('play-header__timer--expired');
  }

  async function handleTimerExpired() {
    if (state.submitted) return;
    state.submitted = true;
    showToast("Time's up! Submitting your quiz…");

    try {
      await flushAllAnswers();
      await api.post('/api/exams/' + encodeURIComponent(state.sessionId) + '/submit');
    } catch (err) {
      // 409 ALREADY_SUBMITTED is expected if the server already finalized
      // the session (e.g. via a previous GET after deadline).
      if (!err || err.code !== 'ALREADY_SUBMITTED') {
        console.warn('Auto-submit failed:', err && err.message);
      }
    }

    clearCurrentIndex();
    await showResults();
  }

  // ---------- submit ----------

  async function flushAllAnswers() {
    var tasks = Object.keys(state.answers).map(function (qId) {
      var ans = state.answers[qId];
      if (ans && ans.selected !== null && ans.selected !== undefined) {
        return api
          .put('/api/exams/' + encodeURIComponent(state.sessionId) + '/answer', {
            questionId: qId,
            selected: ans.selected,
          })
          .catch(function (err) {
            console.warn('Flush failed for', qId, ':', err.message);
          });
      }
      return Promise.resolve();
    });
    await Promise.all(tasks);
  }

  function countUnanswered() {
    var answered = 0;
    state.questions.forEach(function (q) {
      var ans = state.answers[q._id];
      if (ans && ans.selected) answered += 1;
    });
    return state.questions.length - answered;
  }

  async function handleSubmit() {
    if (state.submitted) return;

    var unanswered = countUnanswered();
    var confirmMessage =
      unanswered > 0
        ? 'You still have ' +
          unanswered +
          ' unanswered question' +
          (unanswered === 1 ? '' : 's') +
          '. You cannot change answers after submitting.'
        : 'You cannot change answers after submitting.';

    var confirmed = await window.MedPrep.toast.confirm({
      title: 'Submit your quiz?',
      message: confirmMessage,
      confirmLabel: 'Submit quiz',
      cancelLabel: 'Keep working',
    });
    if (!confirmed) return;

    state.submitted = true;
    stopTimer();

    try {
      await flushAllAnswers();
      await api.post('/api/exams/' + encodeURIComponent(state.sessionId) + '/submit');
      clearCurrentIndex();
      await showResults();
    } catch (err) {
      state.submitted = false;
      window.MedPrep.toast.error('Could not submit: ' + (err.message || 'unknown error'));
    }
  }

  // ---------- results ----------

  function hidePlayView() {
    var view = document.querySelector('[data-play-view]');
    if (view) view.classList.add('is-hidden');
  }

  function renderResults(results) {
    var summary = results.summary || {};

    hidePlayView();

    var overlay = document.querySelector('[data-results-overlay]');
    if (!overlay) return;
    overlay.classList.add('results-overlay--visible');

    document.querySelector('[data-result-score]').textContent =
      Math.round(summary.scorePercentage || 0) + '%';
    document.querySelector('[data-result-correct]').textContent = String(summary.correct || 0);
    document.querySelector('[data-result-incorrect]').textContent = String(summary.incorrect || 0);
    document.querySelector('[data-result-unanswered]').textContent = String(
      summary.unanswered || 0
    );

    var secs = summary.timeUsedSeconds || 0;
    var mins = Math.floor(secs / 60);
    var rem = secs % 60;
    document.querySelector('[data-result-time]').textContent =
      mins + ':' + String(rem).padStart(2, '0');

    // Auto-submitted indicator
    var autoMsg = document.querySelector('[data-results-auto-message]');
    if (autoMsg) {
      if (results.session && results.session.autoSubmitted) {
        autoMsg.classList.remove('is-hidden');
      } else {
        autoMsg.classList.add('is-hidden');
      }
    }

    // Try again link — preserve subject when known
    var tryAgain = document.querySelector('[data-results-try-again]');
    if (tryAgain) {
      if (state.session && state.session.subject && state.session.subject.slug) {
        tryAgain.href = '/quiz?subject=' + encodeURIComponent(state.session.subject.slug);
      } else {
        tryAgain.href = '/subjects';
      }
    }

    // View full results — link to the dedicated results page
    var viewFull = document.querySelector('[data-results-view-full]');
    if (viewFull) {
      viewFull.href = '/results?session=' + encodeURIComponent(state.sessionId);
    }
  }

  async function showResults() {
    try {
      var results = await api.get('/api/exams/' + encodeURIComponent(state.sessionId) + '/results');
      renderResults(results);
    } catch (err) {
      showFullError('Could not load results', err.message || 'Unknown error');
    }
  }

  // ---------- load ----------

  async function loadOfflineSession(sessionId) {
    try {
      if (!window.MedPrep || !window.MedPrep.idb) {
        showFullError(
          'Offline support unavailable',
          'This browser does not support offline storage.'
        );
        return;
      }

      var session = await window.MedPrep.idb.getSession(sessionId);
      if (!session) {
        showFullError(
          'Offline session not found',
          'This offline quiz is no longer stored in this browser.'
        );
        return;
      }

      state.session = {
        _id: session.sessionId,
        mode: session.mode,
        status: session.status,
        subject: session.subject,
        difficulty: session.difficulty,
        questionType: session.questionType,
        startedAt: session.startedAt,
        endsAt: session.endsAt,
        submittedAt: session.submittedAt,
        durationMinutes: session.durationMinutes,
        autoSubmitted: session.autoSubmitted,
        serverNow: new Date().toISOString(),
        remainingSeconds: session.endsAt
          ? Math.max(0, Math.ceil((new Date(session.endsAt).getTime() - Date.now()) / 1000))
          : null,
      };
      state.questions = session.questions || [];
      state.answers = {};
      (session.answers || []).forEach(function (a) {
        state.answers[a.questionId] = { selected: a.selected, flagged: a.flagged };
      });

      if (session.status !== 'in-progress') {
        await showOfflineResults(session);
        return;
      }

      renderHeader();
      state.currentIndex = loadCurrentIndex();
      setupFlagButton();
      renderQuestion();

      if (session.mode === 'exam' && session.endsAt) {
        startTimer();
      }
    } catch (err) {
      showFullError('Could not load offline session', (err && err.message) || 'Unknown error');
    }
  }

  async function loadSession() {
    var q = parseQuery();
    if (!q.session) {
      showFullError('No session specified', 'Return to the Subjects page to start a quiz.');
      return;
    }

    state.sessionId = q.session;

    // NEW: check for offline session prefix
    if (q.session.indexOf('offline-') === 0) {
      await loadOfflineSession(q.session);
      return;
    }

    try {
      var data = await api.get('/api/exams/' + encodeURIComponent(q.session));
      state.session = data.session;
      state.questions = data.questions || [];

      (data.answers || []).forEach(function (a) {
        state.answers[a.questionId] = {
          selected: a.selected,
          flagged: a.flagged,
        };
      });

      if (state.session.status !== 'in-progress') {
        await showResults();
        return;
      }

      renderHeader();

      // Restore last visited question
      state.currentIndex = loadCurrentIndex();

      setupFlagButton();
      renderQuestion();

      if (state.session.mode === 'exam' && state.session.endsAt) {
        startTimer();
      }
    } catch (err) {
      if (err && err.status === 404) {
        showFullError(
          'Session not found',
          'This quiz session no longer exists. It may have been removed or expired.'
        );
      } else {
        showFullError(
          'Could not load the session',
          (err && err.message) || 'Something went wrong. Please try again.'
        );
      }
    }
  }

  // ---------- wiring ----------

  function wireControls() {
    var prev = document.querySelector('[data-prev]');
    var next = document.querySelector('[data-next]');
    var submit = document.querySelector('[data-submit-quiz]');

    if (prev) prev.addEventListener('click', prevQuestion);
    if (next) next.addEventListener('click', nextQuestion);
    if (submit) submit.addEventListener('click', handleSubmit);
  }

  // Register quiz keyboard shortcuts with the global shortcuts module
  function registerQuizShortcuts() {
    if (!window.MedPrep || !window.MedPrep.shortcuts) return;

    window.MedPrep.shortcuts.register({
      scope: 'Quiz',
      keys: 'ArrowLeft',
      label: 'Previous question',
      description: 'Go back to the previous question',
      handler: function (e) {
        e.preventDefault();
        prevQuestion();
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Quiz',
      keys: 'ArrowRight',
      label: 'Next question',
      description: 'Advance to the next question',
      handler: function (e) {
        e.preventDefault();
        nextQuestion();
      },
    });

    // 1–4 select answer A–D
    ['1', '2', '3', '4'].forEach(function (num, i) {
      var label = ['A', 'B', 'C', 'D'][i];
      window.MedPrep.shortcuts.register({
        scope: 'Quiz',
        keys: num,
        label: 'Select option ' + label,
        description: 'Choose answer ' + label,
        handler: function (e) {
          e.preventDefault();
          var q = state.questions[state.currentIndex];
          if (!q) return;
          // Simulate selecting the option
          var input = document.querySelector(
            '[data-option-input][value="' + label + '"]'
          );
          if (input) {
            input.checked = true;
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
        },
      });
    });

    // F to flag current question
    window.MedPrep.shortcuts.register({
      scope: 'Quiz',
      keys: 'f',
      label: 'Flag for review',
      description: 'Toggle flag on the current question',
      handler: function (e) {
        e.preventDefault();
        var flagBtn = document.querySelector('[data-flag-btn]');
        if (flagBtn) flagBtn.click();
      },
    });
  }

  function wireVisibilityCatchup() {
    // When the tab becomes visible again, recompute the timer immediately.
    // Browsers throttle setInterval to >= 1/s in background tabs, but the
    // next tick after foregrounding may lag — forcing a tick avoids a
    // 1-second gap where the display shows an old value.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.timer.intervalId !== null) {
        tickTimer();
      }
    });
  }

  function boot() {
    wireControls();
    registerQuizShortcuts();
    wireVisibilityCatchup();
    loadSession();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();



