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

  function boot() {
    wireThemeToggle();
    wireMobileMenu();
    wireStatCounters();
    setFooterYear();
    loadSubjects();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
