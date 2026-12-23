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
    return (
      '<a class="subject-card" href="/subjects/' +
      encodeURIComponent(subject.slug || '') +
      '" data-subject-slug="' +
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
      '</a>'
    );
  }

  function renderGrid(subjects) {
    var grid = document.querySelector('[data-subjects-grid]');
    if (!grid) return;

    if (subjects.length === 0) {
      grid.innerHTML =
        '<div class="empty-state">' +
        '<h2 class="empty-state__title">No subjects found</h2>' +
        '<p class="empty-state__body">Try a different category or clear the search.</p>' +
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
    if (shown === total) {
      el.textContent = total + ' subject' + (total === 1 ? '' : 's');
    } else {
      el.textContent = shown + ' of ' + total + ' subjects';
    }
  }

  // ---------- filtering ----------

  function applyFilters() {
    var query = searchQuery.trim().toLowerCase();

    var filtered = allSubjects.filter(function (s) {
      if (activeCategory !== 'all' && s.category !== activeCategory) return false;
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

  // ---------- data ----------

  async function loadSubjects() {
    try {
      var subjects = await api.get('/api/subjects');
      if (!Array.isArray(subjects)) {
        renderError('Unexpected response while loading subjects.');
        return;
      }
      allSubjects = subjects;
      applyFilters();
    } catch (err) {
      renderError((err && err.message) || 'Could not load subjects.');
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
    loadSubjects();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
