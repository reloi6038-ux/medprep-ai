/**
 * public/js/quiz.js
 * ---------------------------------------------------------------------------
 * Quiz setup page logic. Reads ?subject=X&topic=Y from the URL, loads the
 * subject for context, and on submit either:
 *   - creates a session from the bank (POST /api/exams), or
 *   - generates AI questions first, then creates a session from those IDs
 *
 * Redirects to /play?session=<id> on success.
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

  function parseQuery() {
    var params = new URLSearchParams(window.location.search);
    return {
      subject: params.get('subject') || '',
      topic: params.get('topic') || '',
    };
  }

  function humanize(slug) {
    return String(slug || '')
      .split('-')
      .filter(Boolean)
      .map(function (w) {
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  function showError(message) {
    var box = document.querySelector('[data-form-error]');
    if (!box) return;
    box.textContent = message;
    box.classList.remove('is-hidden');
  }

  function clearError() {
    var box = document.querySelector('[data-form-error]');
    if (box) box.classList.add('is-hidden');
  }

  function setSubmitting(busy) {
    var btn = document.querySelector('[data-submit]');
    if (!btn) return;
    btn.disabled = busy;
    btn.classList.toggle('btn-loading', Boolean(busy));
    btn.textContent = busy ? 'Starting…' : 'Start quiz';
  }

  function setContext(subjectName, topicLabel) {
    var ctx = document.querySelector('[data-quiz-context]');
    if (ctx) {
      ctx.innerHTML =
        '<p class="quiz-context__line">' +
        'Subject: <strong>' +
        escapeHtml(subjectName) +
        '</strong>' +
        (topicLabel
          ? ' · Topic: <strong>' + escapeHtml(topicLabel) + '</strong>'
          : ' · All topics') +
        '</p>';
    }

    var bc = document.querySelector('[data-breadcrumb-subject]');
    var q = parseQuery();
    if (bc && q.subject) {
      bc.innerHTML =
        '<a href="/subjects/' +
        encodeURIComponent(q.subject) +
        '">' +
        escapeHtml(subjectName) +
        '</a>';
    }
  }

  async function loadContext() {
    var q = parseQuery();
    if (!q.subject) {
      showError('No subject specified. Please choose a subject from the Subjects page.');
      return;
    }
    try {
      var subject = await api.get('/api/subjects/' + encodeURIComponent(q.subject));
      var topicLabel = q.topic ? humanize(q.topic) : '';
      setContext(subject.name || q.subject, topicLabel);
      document.title = 'Configure quiz — ' + (subject.name || q.subject) + ' — MedPrep AI';
    } catch (err) {
      showError('Could not load subject: ' + (err.message || 'unknown error'));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    clearError();

    var form = event.currentTarget;
    var data = new FormData(form);
    var mode = data.get('mode');
    var difficulty = data.get('difficulty');
    var count = parseInt(data.get('count'), 10);
    var durationMinutes = parseInt(data.get('durationMinutes'), 10);
    var source = data.get('source');
    var q = parseQuery();

    if (!q.subject) {
      showError('No subject specified. Please return to the Subjects page.');
      return;
    }

    if (!Number.isFinite(count) || count < 1 || count > 30) {
      showError('Number of questions must be between 1 and 30.');
      return;
    }

    if (mode === 'exam') {
      if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
        showError('Duration must be between 1 and 180 minutes.');
        return;
      }
    }

    setSubmitting(true);

    // ---------- OFFLINE BRANCH ----------
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (source === 'ai') {
        showError(
          'AI-generated questions require an internet connection. Choose "From bank" or reconnect.'
        );
        setSubmitting(false);
        return;
      }
      await handleOfflineSubmit({
        subject: q.subject,
        topic: q.topic,
        difficulty: difficulty,
        mode: mode,
        count: count,
        durationMinutes: durationMinutes,
      });
      return;
    }

    try {
      var questionIds = null;

      if (source === 'ai') {
        // Step 1: generate AI questions (saved to the bank)
        var genPayload = {
          subject: q.subject,
          topic: q.topic || 'general',
          difficulty: difficulty === 'mixed' ? 'intermediate' : difficulty,
          questionType: 'mcq',
          count: Math.min(count, 20),
          includeAnswers: false,
          bypassCache: true,
        };

        var generated = await api.post('/api/ai/questions/generate', genPayload);
        if (!Array.isArray(generated) || generated.length === 0) {
          showError('AI could not generate questions. Try "From bank" instead.');
          setSubmitting(false);
          return;
        }
        questionIds = generated
          .map(function (item) {
            return item && item._id;
          })
          .filter(Boolean);

        if (questionIds.length === 0) {
          showError('AI returned no valid questions. Try "From bank" instead.');
          setSubmitting(false);
          return;
        }
      }

      // Step 2: create the exam session
      var sessionPayload = {
        mode: mode,
        subject: q.subject,
        topic: q.topic || undefined,
        difficulty: difficulty,
        count: questionIds ? questionIds.length : count,
      };
      if (questionIds) sessionPayload.questionIds = questionIds;
      if (mode === 'exam') sessionPayload.durationMinutes = durationMinutes;

      var session = await api.post('/api/exams', sessionPayload);
      var sessionId = session && session.session && session.session._id;
      if (!sessionId) {
        showError('Could not create the quiz session. Please try again.');
        setSubmitting(false);
        return;
      }

      window.location.href = '/play?session=' + encodeURIComponent(sessionId);
    } catch (err) {
      showError(err.message || 'Could not start quiz. Please try again.');
      setSubmitting(false);
    }
  }

  function wireForm() {
    var form = document.querySelector('[data-quiz-form]');
    if (!form) return;

    form.addEventListener('submit', handleSubmit);

    function updateDurationVisibility() {
      var mode = form.querySelector('input[name="mode"]:checked');
      var group = form.querySelector('[data-exam-duration-group]');
      if (mode && group) {
        group.hidden = mode.value !== 'exam';
      }
    }

    form.querySelectorAll('input[name="mode"]').forEach(function (radio) {
      radio.addEventListener('change', updateDurationVisibility);
    });
    updateDurationVisibility();
  }

  // ---------- Offline session creation ----------

  function sampleQuestions(questions, count, difficulty) {
    var pool = questions.slice();
    if (difficulty && difficulty !== 'mixed') {
      var filtered = pool.filter(function (q) {
        return q.difficulty === difficulty;
      });
      if (filtered.length >= count) pool = filtered;
    }
    // Shuffle then take first `count`
    for (var i = pool.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, Math.min(count, pool.length));
  }

  async function handleOfflineSubmit(params) {
    try {
      if (!window.MedPrep || !window.MedPrep.bundle) {
        showError('Offline mode requires a modern browser.');
        setSubmitting(false);
        return;
      }

      var bundle = await window.MedPrep.bundle.getCached(params.subject);
      if (!bundle) {
        showError(
          'No offline bundle for this subject. Connect to the internet and download it from the subject page first.'
        );
        setSubmitting(false);
        return;
      }

      var pool = Array.isArray(bundle.questions) ? bundle.questions : [];
      if (pool.length === 0) {
        showError('The offline bundle has no questions.');
        setSubmitting(false);
        return;
      }

      var selected = sampleQuestions(pool, params.count, params.difficulty);
      if (selected.length === 0) {
        showError('Could not find enough questions in the offline bundle.');
        setSubmitting(false);
        return;
      }

      var sessionId = 'offline-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      var now = new Date();
      var endsAt =
        params.mode === 'exam'
          ? new Date(now.getTime() + params.durationMinutes * 60 * 1000).toISOString()
          : null;

      await window.MedPrep.idb.saveSession({
        sessionId: sessionId,
        offline: true,
        mode: params.mode,
        subject: bundle.subject || { name: params.subject, slug: params.subject },
        topic: params.topic ? { slug: params.topic, name: params.topic } : null,
        difficulty: params.difficulty,
        questionType: 'mcq',
        questions: selected,
        answers: selected.map(function (q) {
          return { questionId: q._id, selected: null, flagged: false };
        }),
        startedAt: now.toISOString(),
        endsAt: endsAt,
        durationMinutes: params.mode === 'exam' ? params.durationMinutes : null,
        status: 'in-progress',
        pendingSync: false,
        autoSubmitted: false,
        results: null,
      });

      window.location.href = '/play?session=' + encodeURIComponent(sessionId);
    } catch (err) {
      showError('Could not start offline quiz: ' + (err.message || 'unknown error'));
      setSubmitting(false);
    }
  }

  // ---------- Premium quiz setup helpers (Phase 25) ----------

  function capitalize(slug) {
    return String(slug || '')
      .split('-')
      .filter(Boolean)
      .map(function (w) {
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }

  function updateSummary() {
    var subjectEl = document.querySelector('[data-summary-subject]');
    if (!subjectEl) return; // old markup — skip
    var form = document.querySelector('[data-quiz-form]');
    if (!form) return;
    var data = new FormData(form);
    var mode = data.get('mode') || 'practice';
    var difficulty = data.get('difficulty') || 'mixed';
    var count = parseInt(data.get('count'), 10) || 10;
    var duration = parseInt(data.get('durationMinutes'), 10) || 30;
    var source = data.get('source') || 'bank';
    var q = parseQuery();

    subjectEl.textContent = q.subject ? capitalize(q.subject) : '—';
    var topicEl = document.querySelector('[data-summary-topic]');
    if (topicEl) topicEl.textContent = q.topic ? capitalize(q.topic) : 'All topics';

    var modeEl = document.querySelector('[data-summary-mode]');
    if (modeEl) modeEl.textContent = mode === 'exam' ? 'Exam' : 'Practice';

    var diffEl = document.querySelector('[data-summary-difficulty]');
    if (diffEl) diffEl.textContent = capitalize(difficulty);

    var countEl = document.querySelector('[data-summary-count]');
    if (countEl) countEl.textContent = String(count);

    var srcEl = document.querySelector('[data-summary-source]');
    if (srcEl) srcEl.textContent = source === 'ai' ? 'AI-generated' : 'From bank';

    var durationRow = document.querySelector('[data-summary-duration-row]');
    var durationEl = document.querySelector('[data-summary-duration]');
    var estimateEl = document.querySelector('[data-summary-estimate]');
    var noteEl = document.querySelector('[data-summary-note]');

    var estimate, note;
    if (mode === 'exam') {
      if (durationRow) durationRow.hidden = false;
      if (durationEl) durationEl.textContent = duration + ' min';
      estimate = duration + ' minute exam';
      note = 'Timer will auto-submit when time expires.';
    } else {
      if (durationRow) durationRow.hidden = true;
      var estimated = Math.max(1, Math.round(count * 1.2));
      estimate = '~' + estimated + ' minutes';
      note = 'No time limit — answer at your own pace.';
    }
    if (source === 'ai') {
      note += ' AI generation requires an internet connection.';
    }
    if (estimateEl) estimateEl.textContent = estimate;
    if (noteEl) noteEl.textContent = note;
  }

  function wireStepperButtons() {
    var countInput = document.querySelector('input[name="count"]');
    var decC = document.querySelector('[data-count-dec]');
    var incC = document.querySelector('[data-count-inc]');
    if (countInput && decC) {
      decC.addEventListener('click', function () {
        var v = parseInt(countInput.value, 10) || 10;
        countInput.value = Math.max(1, v - 1);
        updateSummary();
      });
    }
    if (countInput && incC) {
      incC.addEventListener('click', function () {
        var v = parseInt(countInput.value, 10) || 10;
        countInput.value = Math.min(30, v + 1);
        updateSummary();
      });
    }

    var durInput = document.querySelector('input[name="durationMinutes"]');
    var decD = document.querySelector('[data-duration-dec]');
    var incD = document.querySelector('[data-duration-inc]');
    if (durInput && decD) {
      decD.addEventListener('click', function () {
        var v = parseInt(durInput.value, 10) || 30;
        durInput.value = Math.max(1, v - 5);
        updateSummary();
      });
    }
    if (durInput && incD) {
      incD.addEventListener('click', function () {
        var v = parseInt(durInput.value, 10) || 30;
        durInput.value = Math.min(180, v + 5);
        updateSummary();
      });
    }
  }

  // ---------- Quick-start presets (Phase 25.5) ----------

  function wirePresets() {
    var presets = {
      quick: { mode: 'practice', count: 10, duration: 30 },
      standard: { mode: 'practice', count: 20, duration: 45 },
      exam: { mode: 'exam', count: 30, duration: 60 },
    };

    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-preset');
        var p = presets[name];
        if (!p) return;
        var form = document.querySelector('[data-quiz-form]');
        if (!form) return;

        var modeInput = form.querySelector('input[name="mode"][value="' + p.mode + '"]');
        if (modeInput) {
          modeInput.checked = true;
          modeInput.dispatchEvent(new Event('change', { bubbles: true }));
        }

        var countInput = form.querySelector('input[name="count"]');
        if (countInput) {
          countInput.value = p.count;
          countInput.dispatchEvent(new Event('input', { bubbles: true }));
        }

        if (p.mode === 'exam') {
          var durInput = form.querySelector('input[name="durationMinutes"]');
          if (durInput) {
            durInput.value = p.duration;
            durInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }

        // Highlight active preset
        document.querySelectorAll('[data-preset]').forEach(function (b) {
          b.classList.toggle('quiz-preset--active', b === btn);
        });

        if (typeof updateSummary === 'function') updateSummary();
      });
    });
  }

  function boot() {
    wireForm();
    wireStepperButtons();
    wirePresets();
    loadContext();
    updateSummary();
    var form = document.querySelector('[data-quiz-form]');
    if (form) {
      form.addEventListener('input', updateSummary);
      form.addEventListener('change', updateSummary);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
