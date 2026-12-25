/**
 * public/js/subjects.js
 * ---------------------------------------------------------------------------
 * Subject browser logic. Loads /api/subjects, then filters by category and
 * search query. Runs after chrome.js (theme toggle, mobile menu, footer year).
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  var CATEGORY_LABELS = {
    'basic-sciences': 'Basic Sciences',
    'clinical-medicine': 'Clinical Medicine',
    'surgical-sciences': 'Surgical Sciences',
    'other-disciplines': 'Other',
  };

  var allSubjects = [];
  var activeCategory = 'all';
  var searchQuery = '';
  var downloadedSlugs = new Set();
  var offlineMode = false;

  // ---------- escaping ----------

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- rendering ----------

  function renderSubjectCard(subject) {
    var category = subject.category || 'other-disciplines';
    var label = CATEGORY_LABELS[category] || category;
    var topics = subject.topicCount || 0;
    var isDownloaded = downloadedSlugs.has(subject.slug);
    return (
      '<a class="subject-card' +
      (isDownloaded ? ' subject-card--downloaded' : '') +
      '" href="/subjects/' +
      encodeURIComponent(subject.slug || '') +
      '" data-subject-slug="' +
      escapeHtml(subject.slug || '') +
      '">' +
      (isDownloaded
        ? '<span class="subject-card__download-badge" aria-label="Downloaded for offline">' +
          '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M20 6L9 17l-5-5"/>' +
          '</svg>' +
          '</span>'
        : '') +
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
      '</a>'
    );
  }

  function renderGrid(subjects) {
    var grid = document.querySelector('[data-subjects-grid]');
    if (!grid) return;

    if (subjects.length === 0) {
      var title = 'No subjects found';
      var body = 'Try a different category or clear the search.';
      if (activeCategory === 'downloaded') {
        title = 'No downloaded subjects yet';
        body =
          'Open any subject and click "Download for offline" to add it here for offline study.';
      }
      grid.innerHTML =
        '<div class="empty-state">' +
        '<h2 class="empty-state__title">' +
        title +
        '</h2>' +
        '<p class="empty-state__body">' +
        body +
        '</p>' +
        '</div>';
      return;
    }

    grid.innerHTML = subjects.map(renderSubjectCard).join('');
  }

  function renderError(message) {
    var grid = document.querySelector('[data-subjects-grid]');
    if (!grid) return;
    grid.innerHTML =
      '<div class="subject-grid__error">' +
      '<p>' +
      escapeHtml(message) +
      '</p>' +
      '<button type="button" class="btn btn-secondary" data-retry>' +
      'Retry' +
      '</button>' +
      '</div>';
    var btn = grid.querySelector('[data-retry]');
    if (btn) btn.addEventListener('click', loadSubjects);
  }

  function updateCount(shown, total) {
    var el = document.querySelector('[data-subjects-count]');
    if (!el) return;
    if (offlineMode) {
      el.textContent =
        'Offline — showing ' + total + ' downloaded subject' + (total === 1 ? '' : 's');
    } else if (shown === total) {
      el.textContent = total + ' subject' + (total === 1 ? '' : 's');
    } else {
      el.textContent = shown + ' of ' + total + ' subjects';
    }
  }

  // ---------- filtering ----------

  function applyFilters() {
    var query = searchQuery.trim().toLowerCase();

    var filtered = allSubjects.filter(function (s) {
      if (activeCategory === 'downloaded') {
        if (!downloadedSlugs.has(s.slug)) return false;
      } else if (activeCategory !== 'all' && s.category !== activeCategory) {
        return false;
      }
      if (query) {
        var nameMatch = (s.name || '').toLowerCase().indexOf(query) !== -1;
        var slugMatch = (s.slug || '').toLowerCase().indexOf(query) !== -1;
        if (!nameMatch && !slugMatch) return false;
      }
      return true;
    });

    renderGrid(filtered);
    updateCount(filtered.length, allSubjects.length);
  }

  // ---------- wiring ----------

  function wireSearch() {
    var input = document.querySelector('[data-search-input]');
    if (!input) return;
    input.addEventListener('input', function (event) {
      searchQuery = event.target.value || '';
      applyFilters();
    });
  }

  function wireCategoryTabs() {
    var container = document.querySelector('[data-category-tabs]');
    if (!container) return;
    var tabs = container.querySelectorAll('[data-category]');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var value = tab.getAttribute('data-category') || 'all';
        activeCategory = value;
        tabs.forEach(function (t) {
          var isActive = t === tab;
          t.classList.toggle('category-tab--active', isActive);
          t.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        applyFilters();
      });
    });
  }

  // ---------- download state + offline fallback (Phase 26.8) ----------

  async function loadDownloadedSlugs() {
    downloadedSlugs.clear();
    try {
      if (
        typeof window === 'undefined' ||
        !window.MedPrep ||
        !window.MedPrep.idb ||
        !window.MedPrep.idb.listBundles
      ) {
        return;
      }
      var bundles = await window.MedPrep.idb.listBundles();
      bundles.forEach(function (b) {
        if (b && b.subjectSlug) downloadedSlugs.add(b.subjectSlug);
      });
    } catch (err) {
      console.warn('[subjects] Could not read IDB bundles:', err.message);
    }
  }

  async function loadSubjectsFromCache() {
    offlineMode = true;
    downloadedSlugs.clear();
    if (
      typeof window === 'undefined' ||
      !window.MedPrep ||
      !window.MedPrep.idb ||
      !window.MedPrep.idb.listBundles
    ) {
      allSubjects = [];
      applyFilters();
      return;
    }
    try {
      var bundles = await window.MedPrep.idb.listBundles();
      var cacheSubjects = bundles.map(function (b) {
        var payload = b.payload || {};
        var subj = payload.subject || {};
        return {
          _id: subj._id || null,
          name: subj.name || b.subjectSlug || 'Unknown',
          slug: b.subjectSlug,
          category: subj.category || 'other-disciplines',
          topicCount: (payload.topics || []).length,
        };
      });
      allSubjects = cacheSubjects;
      downloadedSlugs = new Set(
        cacheSubjects.map(function (s) {
          return s.slug;
        })
      );
      applyFilters();
    } catch (err) {
      allSubjects = [];
      applyFilters();
    }
  }

  // ---------- data ----------

  async function loadSubjects() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await loadSubjectsFromCache();
      return;
    }
    try {
      var subjects = await api.get('/api/subjects');
      if (!Array.isArray(subjects)) {
        renderError('Unexpected response while loading subjects.');
        return;
      }
      allSubjects = subjects;
      offlineMode = false;
      await loadDownloadedSlugs();
      applyFilters();
    } catch (err) {
      try {
        await loadSubjectsFromCache();
        if (allSubjects.length === 0) {
          renderError((err && err.message) || 'Could not load subjects.');
        }
      } catch {
        renderError((err && err.message) || 'Could not load subjects.');
      }
    }
  }

  // ---------- boot ----------

  // ---------- Create subject (Phase 25.5) ----------

  function renderCreateSubjectForm() {
    return (
      '<form class="inline-create-form inline-create-form--subject" data-create-subject-form novalidate>' +
      '<div class="inline-create-form__row">' +
      '<input type="text" name="name" class="inline-create-form__input" ' +
      'placeholder="Subject name (e.g. Dermatology)" required maxlength="120" />' +
      '<select name="category" class="inline-create-form__input" required>' +
      '<option value="">Choose category…</option>' +
      '<option value="basic-sciences">Basic Sciences</option>' +
      '<option value="clinical-medicine">Clinical Medicine</option>' +
      '<option value="surgical-sciences">Surgical Sciences</option>' +
      '<option value="other-disciplines">Other Disciplines</option>' +
      '</select>' +
      '<button type="submit" class="btn btn-primary" data-create-subject-submit>Create</button>' +
      '<button type="button" class="btn btn-secondary" data-cancel-subject>Cancel</button>' +
      '</div>' +
      '<input type="text" name="slug" class="inline-create-form__input" ' +
      'placeholder="Slug (optional — auto-generated)" maxlength="80" />' +
      '<p class="inline-create-form__error is-hidden" data-create-subject-error role="alert"></p>' +
      '</form>'
    );
  }

  function wireAddSubjectButton() {
    var btn = document.querySelector('[data-add-subject]');
    if (!btn) return;

    btn.addEventListener('click', function () {
      var grid = document.querySelector('[data-subjects-grid]');
      if (!grid) return;
      if (grid.parentNode.querySelector('[data-create-subject-form]')) {
        grid.parentNode
          .querySelector('[data-create-subject-form]')
          .scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      grid.insertAdjacentHTML('beforebegin', renderCreateSubjectForm());
      wireCreateSubjectForm();
      var nameInput = grid.parentNode.querySelector('input[name="name"]');
      if (nameInput) nameInput.focus();
    });
  }

  function wireCreateSubjectForm() {
    var form = document.querySelector('[data-create-subject-form]');
    if (!form || form.dataset.wired === '1') return;
    form.dataset.wired = '1';

    var cancel = form.querySelector('[data-cancel-subject]');
    if (cancel)
      cancel.addEventListener('click', function () {
        form.remove();
      });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var submit = form.querySelector('[data-create-subject-submit]');
      var errEl = form.querySelector('[data-create-subject-error]');
      var data = new FormData(form);

      var payload = {
        name: String(data.get('name') || '').trim(),
        category: String(data.get('category') || ''),
      };
      var slug = String(data.get('slug') || '').trim();
      if (slug) payload.slug = slug;

      if (!payload.name || !payload.category) {
        if (errEl) {
          errEl.textContent = 'Name and category are required.';
          errEl.classList.remove('is-hidden');
        }
        return;
      }

      submit.disabled = true;
      submit.classList.add('btn-loading');
      if (errEl) errEl.classList.add('is-hidden');

      try {
        await api.post('/api/subjects', payload);
        window.location.reload();
      } catch (err) {
        submit.disabled = false;
        submit.classList.remove('btn-loading');
        if (errEl) {
          errEl.textContent = (err && err.message) || 'Failed to create subject.';
          errEl.classList.remove('is-hidden');
        }
      }
    });
  }

  function boot() {
    wireSearch();
    wireCategoryTabs();
    wireAddSubjectButton();
    wireSubjectShortcuts();
    loadSubjects();
  }

  function wireSubjectShortcuts() {
    if (!window.MedPrep || !window.MedPrep.shortcuts) return;

    window.MedPrep.shortcuts.register({
      scope: 'Subjects',
      keys: '/',
      label: 'Focus search',
      description: 'Jump to the search box',
      handler: function (e) {
        e.preventDefault();
        var input = document.querySelector('[data-search-input]');
        if (input) input.focus();
      },
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

