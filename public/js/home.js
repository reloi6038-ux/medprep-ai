/**
 * public/js/home.js
 * ---------------------------------------------------------------------------
 * Landing-page script. Depends on window.MedPrep.storage and window.MedPrep.api
 * (loaded before this file via defer).
 *
 * Responsibilities:
 *   - Theme toggle (light ↔ dark, persists via storage.js)
 *   - Mobile hamburger menu
 *   - Fetch /api/subjects and render a preview grid
 *   - Count-up animation on hero stats
 *   - Footer year
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var storage = MedPrep.storage;
  var api = MedPrep.api;

  // Friendly labels for category slugs returned by the API.
  var CATEGORY_LABELS = {
    'basic-sciences': 'Basic Sciences',
    'clinical-medicine': 'Clinical Medicine',
    'surgical-sciences': 'Surgical Sciences',
    'other-disciplines': 'Other',
  };

  // -------------------------------------------------------------------------
  // Theme toggle
  // -------------------------------------------------------------------------

  function currentEffectiveTheme() {
    if (document.documentElement.getAttribute('data-theme') === 'dark') return 'dark';
    return 'light';
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  function wireThemeToggle() {
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = currentEffectiveTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      if (storage && storage.setTheme) storage.setTheme(next);
    });
  }

  // -------------------------------------------------------------------------
  // Mobile menu
  // -------------------------------------------------------------------------

  function wireMobileMenu() {
    var btn = document.querySelector('[data-menu-toggle]');
    var nav = document.getElementById('primary-nav');
    if (!btn || !nav) return;

    function setOpen(open) {
      nav.classList.toggle('site-nav--open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }

    btn.addEventListener('click', function () {
      var isOpen = nav.classList.contains('site-nav--open');
      setOpen(!isOpen);
    });

    // Close on nav link click (nice UX on mobile)
    nav.addEventListener('click', function (event) {
      if (event.target && event.target.closest('a')) {
        setOpen(false);
      }
    });

    // Close on Escape
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('site-nav--open')) {
        setOpen(false);
        btn.focus();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Subjects preview
  // -------------------------------------------------------------------------

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSubjectCard(subject) {
    var category = subject.category || 'other-disciplines';
    var label = CATEGORY_LABELS[category] || category;
    var topics = subject.topicCount || 0;
    return (
      '<article class="subject-card" data-subject-slug="' +
      escapeHtml(subject.slug || '') +
      '">' +
      '<h3 class="subject-card__name">' +
      escapeHtml(subject.name || 'Untitled') +
      '</h3>' +
      '<div class="subject-card__meta">' +
      '<span class="subject-card__category subject-card__category--' +
      escapeHtml(category) +
      '">' +
      escapeHtml(label) +
      '</span>' +
      '</div>' +
      '<p class="subject-card__topics">' +
      topics +
      ' topic' +
      (topics === 1 ? '' : 's') +
      '</p>' +
      '</article>'
    );
  }

  function renderError(message) {
    return (
      '<div class="subject-grid__error">' +
      '<p>' +
      escapeHtml(message) +
      '</p>' +
      '<button type="button" class="btn btn-secondary" data-subjects-retry>' +
      'Retry' +
      '</button>' +
      '</div>'
    );
  }

  function wireRetry(grid) {
    var btn = grid.querySelector('[data-subjects-retry]');
    if (btn) btn.addEventListener('click', loadSubjects);
  }

  async function loadSubjects() {
    var grid = document.querySelector('[data-subjects-grid]');
    if (!grid || !api) return;

    grid.innerHTML =
      '<div class="subject-card subject-card--skeleton" aria-hidden="true"></div>' +
      '<div class="subject-card subject-card--skeleton" aria-hidden="true"></div>' +
      '<div class="subject-card subject-card--skeleton" aria-hidden="true"></div>';

    try {
      var subjects = await api.get('/api/subjects');
      if (!Array.isArray(subjects)) {
        grid.innerHTML = renderError('Could not load subjects. Unexpected response.');
        wireRetry(grid);
        return;
      }

      // Update the total badge
      var totalEl = document.querySelector('[data-subjects-total]');
      if (totalEl) totalEl.textContent = subjects.length + ' subjects';

      if (subjects.length === 0) {
        grid.innerHTML = '<div class="subject-grid__error"><p>No subjects available yet.</p></div>';
        return;
      }

      // Show first 9 (order from API is category + order)
      var preview = subjects.slice(0, 9);
      grid.innerHTML = preview.map(renderSubjectCard).join('');
    } catch (err) {
      grid.innerHTML = renderError(
        (err && err.message) || 'Could not load subjects. Please try again.'
      );
      wireRetry(grid);
    }
  }

  // -------------------------------------------------------------------------
  // Hero stat count-up
  // -------------------------------------------------------------------------

  function animateCount(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    if (!Number.isFinite(target) || target === 0) return;

    var duration = 800;
    var start = performance.now();

    function tick(now) {
      var elapsed = now - start;
      var progress = Math.min(elapsed / duration, 1);
      // ease-out cubic
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(target * eased));
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = String(target);
      }
    }

    requestAnimationFrame(tick);
  }

  function wireStatCounters() {
    var stats = document.querySelectorAll('[data-count]');
    if (!stats.length) return;

    if (typeof IntersectionObserver === 'undefined') {
      // No IntersectionObserver — just show final values
      stats.forEach(function (el) {
        var target = el.getAttribute('data-count');
        if (target !== null) el.textContent = target;
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            animateCount(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );

    stats.forEach(function (el) {
      observer.observe(el);
    });
  }

  // -------------------------------------------------------------------------
  // Footer year
  // -------------------------------------------------------------------------

  function setFooterYear() {
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // Session resume banner (Phase 26.5)
  // -------------------------------------------------------------------------

  var resumeTicker = null;

  function stopResumeTicker() {
    if (resumeTicker !== null) {
      window.clearInterval(resumeTicker);
      resumeTicker = null;
    }
  }

  function formatRemaining(seconds) {
    if (seconds === null || seconds === undefined) return '';
    var s = Math.max(0, Math.floor(seconds));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return mins + ':' + String(secs).padStart(2, '0');
  }

  function resumeIconSvg(isExpired) {
    if (isExpired) {
      return (
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M20 6L9 17l-5-5"/>' +
        '</svg>'
      );
    }
    return (
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M12 7v5l3 2"/>' +
      '</svg>'
    );
  }

  function renderResumeBanner(banner, session) {
    stopResumeTicker();

    var subjectName = session.subject && session.subject.name ? session.subject.name : 'Quiz';
    var modeLabel = session.mode === 'exam' ? 'Exam' : 'Practice';
    var isExpired = session.state === 'expired';
    var isOffline = Boolean(session.offline);

    var title = isExpired ? modeLabel + ' ended — view your results' : modeLabel + ' in progress';

    var parts = [subjectName, session.answeredCount + '/' + session.totalQuestions + ' answered'];
    if (!isExpired && session.remainingSeconds !== null && session.remainingSeconds !== undefined) {
      parts.push(formatRemaining(session.remainingSeconds) + ' left');
    }
    if (isOffline) parts.push('offline');

    var metaText = parts.join(' · ');
    var actionLabel = isExpired ? 'View results' : 'Resume';
    var href = '/play?session=' + encodeURIComponent(session._id);

    banner.innerHTML =
      '<span class="resume-banner__icon" aria-hidden="true">' +
      resumeIconSvg(isExpired) +
      '</span>' +
      '<div class="resume-banner__content">' +
      '<p class="resume-banner__title">' +
      escapeHtml(title) +
      '</p>' +
      '<p class="resume-banner__meta" data-resume-meta>' +
      escapeHtml(metaText) +
      '</p>' +
      '</div>' +
      '<div class="resume-banner__actions">' +
      '<a class="btn btn-primary btn-sm" href="' +
      href +
      '" data-resume-link>' +
      actionLabel +
      '</a>' +
      '<button type="button" class="resume-banner__dismiss" data-resume-dismiss ' +
      'aria-label="Dismiss resume banner" title="Dismiss">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round">' +
      '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</svg>' +
      '</button>' +
      '</div>';

    banner.hidden = false;

    var dismissBtn = banner.querySelector('[data-resume-dismiss]');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        try {
          window.localStorage.setItem('medprep.resumeDismissed', session._id);
        } catch {
          /* quota / private mode */
        }
        stopResumeTicker();
        banner.hidden = true;
      });
    }

    // Live ticker for exam-mode resumable sessions
    if (!isExpired && session.remainingSeconds !== null && session.remainingSeconds !== undefined) {
      var endsAt = Date.now() + session.remainingSeconds * 1000;
      resumeTicker = window.setInterval(function () {
        if (banner.hidden) {
          stopResumeTicker();
          return;
        }
        var left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        var metaEl = banner.querySelector('[data-resume-meta]');
        if (!metaEl) return;
        var nextParts = [
          subjectName,
          session.answeredCount + '/' + session.totalQuestions + ' answered',
          formatRemaining(left) + ' left',
        ];
        if (isOffline) nextParts.push('offline');
        metaEl.textContent = nextParts.join(' · ');
        if (left <= 0) {
          stopResumeTicker();
          // Flip the banner into the expired state
          session.state = 'expired';
          session.remainingSeconds = 0;
          renderResumeBanner(banner, session);
        }
      }, 1000);
    }
  }

  async function loadResumeBanner() {
    var banner = document.querySelector('[data-resume-banner]');
    if (!banner) return;

    // Stop any ticker from a previous render
    stopResumeTicker();

    var session = null;
    var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    // 1. Online API check
    if (!isOffline && api) {
      try {
        var list = await api.get('/api/exams/in-progress');
        if (Array.isArray(list) && list.length > 0) {
          session = list[0];
        }
      } catch (err) {
        console.warn('[resume] API check failed:', err.message);
      }
    }

    // 2. Offline IDB check
    try {
      if (window.MedPrep && window.MedPrep.idb) {
        var all = await window.MedPrep.idb.getAllSessions();
        var offlineInProgress = all
          .filter(function (s) {
            return s.status === 'in-progress';
          })
          .sort(function (a, b) {
            return new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime();
          });

        if (offlineInProgress.length > 0) {
          var offlineSession = offlineInProgress[0];
          var hasDeadline = Boolean(offlineSession.endsAt);
          var expired = hasDeadline && new Date(offlineSession.endsAt).getTime() <= Date.now();
          var shape = {
            _id: offlineSession.sessionId,
            mode: offlineSession.mode,
            subject: offlineSession.subject || null,
            totalQuestions: (offlineSession.questions || []).length,
            answeredCount: (offlineSession.answers || []).filter(function (a) {
              return a.selected;
            }).length,
            startedAt: offlineSession.startedAt,
            endsAt: offlineSession.endsAt,
            remainingSeconds: hasDeadline
              ? Math.max(
                  0,
                  Math.ceil((new Date(offlineSession.endsAt).getTime() - Date.now()) / 1000)
                )
              : null,
            state: expired ? 'expired' : 'resumable',
            offline: true,
          };
          if (
            !session ||
            new Date(shape.startedAt).getTime() > new Date(session.startedAt).getTime()
          ) {
            session = shape;
          }
        }
      }
    } catch (err) {
      console.warn('[resume] IDB check failed:', err.message);
    }

    if (!session) {
      banner.hidden = true;
      return;
    }

    // 3. Dismissal check — per session
    try {
      var dismissed = window.localStorage.getItem('medprep.resumeDismissed');
      if (dismissed && dismissed === session._id) {
        banner.hidden = true;
        return;
      }
    } catch {
      /* ignore */
    }

    renderResumeBanner(banner, session);
  }

  function boot() {
    wireThemeToggle();
    wireMobileMenu();
    wireStatCounters();
    setFooterYear();
    loadSubjects();
    loadResumeBanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
