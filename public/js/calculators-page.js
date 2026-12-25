/**
 * public/js/calculators-page.js
 * ---------------------------------------------------------------------------
 * DOM logic for /calculators.
 *
 * - Renders the calculator grid from MedPrep.calculators.list()
 * - Wires search + category filter
 * - Opens a calculator in detail view (updates hash for bookmarking)
 * - Live-computes and renders results on every input change
 * - Back button returns to the grid (or browser back)
 *
 * Depends on: calculators.js, toast.js (not used here but loaded), chrome.js
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var calcs = MedPrep.calculators;

  var state = {
    activeCategory: 'all',
    query: '',
    activeCalc: null,
    values: {},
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

  function iconSvg(name) {
    // Category-specific small icon
    var base =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    switch (name) {
      case 'body-metrics':
        return base + '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
      case 'emergency':
        return base + '<path d="M12 2v6M12 16v6M2 12h6M16 12h6"/><circle cx="12" cy="12" r="3"/></svg>';
      case 'cardiology':
        return base + '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
      case 'vte':
        return base + '<path d="M12 22s-8-4-8-12a8 8 0 1 1 16 0c0 8-8 12-8 12z"/><circle cx="12" cy="10" r="3"/></svg>';
      case 'renal':
        return base + '<path d="M7 3c-3 0-5 3-5 7s2 7 5 7c2 0 3-2 3-4V7c0-2-1-4-3-4zM17 3c3 0 5 3 5 7s-2 7-5 7c-2 0-3-2-3-4V7c0-2 1-4 3-4z"/></svg>';
      case 'liver':
        return base + '<path d="M4 6c4-2 10-2 14 0 2 4 2 10 0 12-4 2-8 2-12 0-2-3-2-9-2-12z"/><path d="M8 10c2 1 4 1 6 0"/></svg>';
      case 'paediatric':
        return base + '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-4 4-8 8-8s8 4 8 8"/></svg>';
      case 'infection':
        return base + '<circle cx="12" cy="12" r="6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>';
      case 'surgery':
        return base + '<path d="M6 3l12 18M18 3L6 21"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>';
      case 'neurology':
        return base + '<path d="M12 2a6 6 0 0 0-6 6c0 3 2 5 4 6v6a2 2 0 0 0 4 0v-6c2-1 4-3 4-6a6 6 0 0 0-6-6z"/></svg>';
      default:
        return base + '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h6"/></svg>';
    }
  }

  // ---------- Grid rendering ----------

  function filteredCalculators() {
    var q = state.query.trim().toLowerCase();
    return calcs.list().filter(function (c) {
      if (state.activeCategory !== 'all' && c.category !== state.activeCategory) {
        return false;
      }
      if (!q) return true;
      var hay = (c.name + ' ' + c.description + ' ' + c.id).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function renderCategories() {
    var container = document.querySelector('[data-calc-categories]');
    if (!container) return;
    var current = state.activeCategory;

    var html =
      '<button type="button" class="calc-cat' +
      (current === 'all' ? ' calc-cat--active' : '') +
      '" role="tab" aria-selected="' +
      (current === 'all' ? 'true' : 'false') +
      '" data-category="all">All</button>';

    calcs.listCategories().forEach(function (cat) {
      html +=
        '<button type="button" class="calc-cat' +
        (current === cat.id ? ' calc-cat--active' : '') +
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

  function renderGrid() {
    var grid = document.querySelector('[data-calc-grid]');
    var empty = document.querySelector('[data-calc-empty]');
    if (!grid) return;

    var items = filteredCalculators();

    if (items.length === 0) {
      grid.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }

    if (empty) empty.hidden = true;

    grid.innerHTML = items
      .map(function (c) {
        var catLabel = c.category;
        for (var i = 0; i < calcs.listCategories().length; i++) {
          if (calcs.listCategories()[i].id === c.category) {
            catLabel = calcs.listCategories()[i].label;
            break;
          }
        }
        return (
          '<button type="button" class="calc-card" data-calc-id="' +
          escapeHtml(c.id) +
          '">' +
          '<span class="calc-card__icon" aria-hidden="true">' +
          iconSvg(c.category) +
          '</span>' +
          '<h3 class="calc-card__name">' +
          escapeHtml(c.name) +
          '</h3>' +
          '<p class="calc-card__desc">' +
          escapeHtml(c.description) +
          '</p>' +
          '<span class="calc-card__category">' +
          escapeHtml(catLabel) +
          '</span>' +
          '</button>'
        );
      })
      .join('');
  }

  // ---------- Detail rendering ----------

  function renderForm(calc) {
    var form = document.querySelector('[data-calc-form]');
    if (!form) return;

    state.values = {};
    var html = '';

    calc.fields.forEach(function (field) {
      if (field.type === 'bool') {
        html +=
          '<label class="calc-field calc-field--bool">' +
          '<input type="checkbox" name="' +
          escapeHtml(field.name) +
          '" data-calc-field="' +
          escapeHtml(field.name) +
          '" />' +
          '<span class="calc-field__label">' +
          escapeHtml(field.label) +
          '</span>' +
          '</label>';
      } else if (field.type === 'select') {
        var optionsHtml = field.options
          .map(function (o) {
            return (
              '<option value="' +
              escapeHtml(String(o.value)) +
              '"' +
              (String(o.value) === String(field.defaultValue) ? ' selected' : '') +
              '>' +
              escapeHtml(o.label) +
              '</option>'
            );
          })
          .join('');
        html +=
          '<div class="calc-field">' +
          '<label class="calc-field__label" for="calc-field-' +
          escapeHtml(field.name) +
          '">' +
          escapeHtml(field.label) +
          '</label>' +
          '<select class="calc-field__select" id="calc-field-' +
          escapeHtml(field.name) +
          '" name="' +
          escapeHtml(field.name) +
          '" data-calc-field="' +
          escapeHtml(field.name) +
          '">' +
          optionsHtml +
          '</select>' +
          '</div>';
      } else if (field.type === 'number') {
        html +=
          '<div class="calc-field">' +
          '<label class="calc-field__label" for="calc-field-' +
          escapeHtml(field.name) +
          '">' +
          escapeHtml(field.label) +
          '</label>' +
          '<div class="calc-field__input-wrap">' +
          '<input type="number" class="calc-field__input" id="calc-field-' +
          escapeHtml(field.name) +
          '" name="' +
          escapeHtml(field.name) +
          '" data-calc-field="' +
          escapeHtml(field.name) +
          '" min="' +
          field.min +
          '" max="' +
          field.max +
          '" step="' +
          field.step +
          '" placeholder="' +
          escapeHtml(field.placeholder) +
          '" value="' +
          escapeHtml(String(field.defaultValue)) +
          '" />' +
          (field.unit ? '<span class="calc-field__unit">' + escapeHtml(field.unit) + '</span>' : '') +
          '</div>' +
          '</div>';
      }
    });

    form.innerHTML = html;

    // Wire live calculation on every input change
    form.querySelectorAll('[data-calc-field]').forEach(function (el) {
      var eventName = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(eventName, function () {
        updateValue(calc, el);
        recalculate(calc);
      });
      // Initialise state with the default value
      updateValue(calc, el);
    });
  }

  function updateValue(calc, el) {
    var name = el.getAttribute('data-calc-field');
    if (!name) return;
    if (el.type === 'checkbox') {
      state.values[name] = el.checked;
    } else if (el.tagName === 'SELECT') {
      state.values[name] = el.value;
    } else {
      state.values[name] = el.value;
    }
  }

  function renderHeader(calc) {
    var header = document.querySelector('[data-calc-header]');
    if (!header) return;
    var catLabel = calc.category;
    calcs.listCategories().forEach(function (c) {
      if (c.id === calc.category) catLabel = c.label;
    });
    header.innerHTML =
      '<h1 class="calc-detail__title">' +
      escapeHtml(calc.name) +
      '</h1>' +
      '<p class="calc-detail__desc">' +
      escapeHtml(calc.description) +
      '</p>';
  }

  function recalculate(calc) {
    var result = calc.compute(state.values);
    var resultEl = document.querySelector('[data-calc-result]');
    var placeholderEl = document.querySelector('[data-calc-result-placeholder]');
    if (!resultEl || !placeholderEl) return;

    if (!result || !result.valid) {
      resultEl.hidden = true;
      placeholderEl.hidden = false;
      if (result && result.message) {
        placeholderEl.innerHTML = '<p>' + escapeHtml(result.message) + '</p>';
      } else {
        placeholderEl.innerHTML = '<p>Fill in the fields to see the result.</p>';
      }
      return;
    }

    placeholderEl.hidden = true;
    resultEl.hidden = false;
    resultEl.innerHTML = renderResultHtml(result);
  }

  function renderResultHtml(r) {
    var html = '';

    // Score block
    html += '<div class="calc-result__score-wrap">';
    if (r.scoreLabel) {
      html += '<p class="calc-result__score-label">' + escapeHtml(r.scoreLabel) + '</p>';
    }
    html += '<div class="calc-result__score">';
    html += '<span class="calc-result__score-value">' + escapeHtml(r.scoreDisplay || String(r.score)) + '</span>';
    if (r.scoreUnit) {
      html += '<span class="calc-result__score-unit">' + escapeHtml(r.scoreUnit) + '</span>';
    }
    html += '</div>';
    if (r.categoryLabel) {
      var color = r.categoryColor || 'neutral';
      html +=
        '<span class="calc-result__badge calc-result__badge--' +
        escapeHtml(color) +
        '">' +
        escapeHtml(r.categoryLabel) +
        '</span>';
    }
    html += '</div>';

    // Interpretation
    if (r.interpretation) {
      html += '<p class="calc-result__interp">' + escapeHtml(r.interpretation) + '</p>';
    }

    // Details
    if (Array.isArray(r.details) && r.details.length > 0) {
      html += '<dl class="calc-result__details">';
      r.details.forEach(function (d) {
        html +=
          '<div class="calc-result__detail-row">' +
          '<dt class="calc-result__detail-label">' +
          escapeHtml(d.label) +
          '</dt>' +
          '<dd class="calc-result__detail-value">' +
          escapeHtml(String(d.value)) +
          '</dd>' +
          '</div>';
      });
      html += '</dl>';
    }

    // Recommendations
    if (Array.isArray(r.recommendations) && r.recommendations.length > 0) {
      html += '<ul class="calc-result__recommendations">';
      r.recommendations.forEach(function (rec) {
        html += '<li>' + escapeHtml(rec) + '</li>';
      });
      html += '</ul>';
    }

    return html;
  }

  // ---------- View switching ----------

  function showIndex() {
    var index = document.querySelector('[data-calculators-index]');
    var detail = document.querySelector('[data-calculator-detail]');
    if (index) index.hidden = false;
    if (detail) detail.hidden = true;
    state.activeCalc = null;
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname);
    }
  }

  function showDetail(calc) {
    var index = document.querySelector('[data-calculators-index]');
    var detail = document.querySelector('[data-calculator-detail]');
    if (!index || !detail) return;

    // Track unique calculators tried (for achievements)
    try {
      var seen = JSON.parse(localStorage.getItem('medprep.calculatorsSeen') || '[]');
      if (!Array.isArray(seen)) seen = [];
      if (seen.indexOf(calc.id) === -1) {
        seen.push(calc.id);
        localStorage.setItem('medprep.calculatorsSeen', JSON.stringify(seen));
        if (window.MedPrep && window.MedPrep.achievements) {
          var counts = JSON.parse(localStorage.getItem('medprep.counts') || '{}');
          counts.calculatorsTried = seen.length;
          localStorage.setItem('medprep.counts', JSON.stringify(counts));
          if (seen.length === 15 && window.MedPrep.achievementsUI) {
            window.MedPrep.achievementsUI.watch(
              { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
              {}
            );
          }
        }
      }
    } catch (_) {
      /* ignore */
    }

    state.activeCalc = calc;
    renderHeader(calc);
    renderForm(calc);

    index.hidden = true;
    detail.hidden = false;

    // Reset placeholder
    var placeholder = document.querySelector('[data-calc-result-placeholder]');
    var result = document.querySelector('[data-calc-result]');
    if (placeholder) {
      placeholder.hidden = false;
      placeholder.innerHTML = '<p>Fill in the fields to see the result.</p>';
    }
    if (result) result.hidden = true;

    // Update URL hash
    if (window.location.hash !== '#' + calc.id) {
      history.replaceState(null, '', '#' + calc.id);
    }

    // Trigger initial calculation (with defaults filled in)
    recalculate(calc);

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // ---------- Event wiring ----------

  function wireGrid() {
    var grid = document.querySelector('[data-calc-grid]');
    if (!grid) return;
    grid.addEventListener('click', function (e) {
      var card = e.target.closest('[data-calc-id]');
      if (!card) return;
      var id = card.getAttribute('data-calc-id');
      var calc = calcs.get(id);
      if (calc) showDetail(calc);
    });
  }

  function wireCategories() {
    var container = document.querySelector('[data-calc-categories]');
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
    var input = document.querySelector('[data-calc-search]');
    if (!input) return;
    input.addEventListener('input', function () {
      state.query = input.value || '';
      renderGrid();
    });
  }

  function wireBack() {
    var btn = document.querySelector('[data-calc-back]');
    if (!btn) return;
    btn.addEventListener('click', showIndex);
  }

  function handleHashChange() {
    var hash = window.location.hash.replace('#', '');
    if (!hash) {
      showIndex();
      return;
    }
    var calc = calcs.get(hash);
    if (calc) {
      showDetail(calc);
    } else {
      showIndex();
    }
  }

  // ---------- Boot ----------

  function boot() {
    renderCategories();
    renderGrid();
    wireGrid();
    wireCategories();
    wireSearch();
    wireBack();
    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

