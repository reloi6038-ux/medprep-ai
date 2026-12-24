/**
 * public/js/labs-page.js
 * ---------------------------------------------------------------------------
 * DOM logic for /labs — search + category filter + card rendering.
 *
 * Depends on: lab-ranges.js, chrome.js
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var labs = MedPrep.labRanges;

  var state = {
    activeCategory: 'all',
    query: '',
  };

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return (
        {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        }[c] || c
      );
    });
  }

  function categoryLabel(id) {
    var cats = labs.listCategories();
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === id) return cats[i].label;
    }
    return id;
  }

  function filtered() {
    var q = state.query.trim().toLowerCase();
    return labs.list().filter(function (t) {
      if (state.activeCategory !== 'all' && t.category !== state.activeCategory) {
        return false;
      }
      if (!q) return true;

      var hay = (
        t.name +
        ' ' +
        (t.aliases || []).join(' ') +
        ' ' +
        categoryLabel(t.category)
      ).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function renderCategories() {
    var container = document.querySelector('[data-lab-categories]');
    if (!container) return;
    var current = state.activeCategory;

    var html =
      '<button type="button" class="lab-cat' +
      (current === 'all' ? ' lab-cat--active' : '') +
      '" role="tab" aria-selected="' +
      (current === 'all' ? 'true' : 'false') +
      '" data-category="all">All</button>';

    labs.listCategories().forEach(function (cat) {
      html +=
        '<button type="button" class="lab-cat' +
        (current === cat.id ? ' lab-cat--active' : '') +
        '" role="tab" aria-selected="' +
        (current === cat.id ? 'true' : 'false') +
        '" data-category="' +
        escapeHtml(cat.id) +
        '">' +
        escapeHtml(cat.label) +
        '</button>';
    });

    container.innerHTML = html;
  }

  function renderRange(r) {
    var labelHtml = r.label
      ? '<span class="lab-range__label">' + escapeHtml(r.label) + '</span>'
      : '';
    var valueHtml = '<span class="lab-range__value">' + escapeHtml(r.value);
    if (r.unit) {
      valueHtml += '<span class="lab-range__unit">' + escapeHtml(r.unit) + '</span>';
    }
    valueHtml += '</span>';

    return '<div class="lab-range">' + labelHtml + valueHtml + '</div>';
  }

  function renderCard(test) {
    var isSingle = test.ranges.length === 1 && !test.ranges[0].label;

    var html = '<article class="lab-card" id="' + escapeHtml(test.id) + '">';
    html +=
      '<span class="lab-card__badge">' +
      escapeHtml(categoryLabel(test.category)) +
      '</span>';
    html += '<h2 class="lab-card__name">' + escapeHtml(test.name) + '</h2>';

    if (Array.isArray(test.aliases) && test.aliases.length > 0) {
      html +=
        '<p class="lab-card__aliases">Also: ' +
        escapeHtml(test.aliases.join(' · ')) +
        '</p>';
    }

    html +=
      '<div class="lab-card__ranges' +
      (isSingle ? ' lab-card__ranges--single' : '') +
      '">' +
      test.ranges.map(renderRange).join('') +
      '</div>';

    if (test.criticalValues) {
      html +=
        '<div class="lab-card__critical">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M10.3 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z"/>' +
        '<path d="M12 9v4M12 17h.01"/>' +
        '</svg>' +
        '<span>Critical: ' +
        escapeHtml(test.criticalValues) +
        '</span>' +
        '</div>';
    }

    html += '<p class="lab-card__note">' + escapeHtml(test.note) + '</p>';
    html += '</article>';

    return html;
  }

  function renderGrid() {
    var grid = document.querySelector('[data-lab-grid]');
    var empty = document.querySelector('[data-lab-empty]');
    var count = document.querySelector('[data-lab-count]');
    if (!grid) return;

    var items = filtered();

    if (count) {
      if (items.length === labs.list().length) {
        count.textContent = items.length + ' tests';
      } else {
        count.textContent = items.length + ' of ' + labs.list().length + ' tests';
      }
    }

    if (items.length === 0) {
      grid.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }

    if (empty) empty.hidden = true;

    // Sort by category then name for consistent ordering
    items.sort(function (a, b) {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.name.localeCompare(b.name);
    });

    grid.innerHTML = items.map(renderCard).join('');
  }

  function wireCategories() {
    var container = document.querySelector('[data-lab-categories]');
    if (!container) return;
    container.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-category]');
      if (!tab) return;
      var cat = tab.getAttribute('data-category');
      state.activeCategory = cat;
      renderCategories();
      renderGrid();
    });
  }

  function wireSearch() {
    var input = document.querySelector('[data-lab-search]');
    if (!input) return;
    input.addEventListener('input', function () {
      state.query = input.value || '';
      renderGrid();
    });
  }

  function focusFromHash() {
    var hash = window.location.hash.replace('#', '');
    if (!hash) return;
    // Clear filters so the target card is definitely rendered
    state.activeCategory = 'all';
    state.query = '';
    var search = document.querySelector('[data-lab-search]');
    if (search) search.value = '';
    renderCategories();
    renderGrid();
    var el = document.getElementById(hash);
    if (el) {
      window.requestAnimationFrame(function () {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('lab-card--highlight');
        window.setTimeout(function () {
          el.classList.remove('lab-card--highlight');
        }, 1800);
      });
    }
  }

  function boot() {
    renderCategories();
    renderGrid();
    wireCategories();
    wireSearch();
    focusFromHash();
    window.addEventListener('hashchange', focusFromHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
