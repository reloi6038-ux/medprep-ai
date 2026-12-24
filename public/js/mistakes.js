/**
 * public/js/mistakes.js
 * ---------------------------------------------------------------------------
 * Mistake review page logic. Fetches GET /api/exams/mistakes with optional
 * subject / topic filters, renders cards with the correct answer, the user's
 * last wrong answer, and the explanation.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  var state = {
    subject: '',
    topic: '',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showLoading() {
    var loading = document.querySelector('[data-mistakes-loading]');
    var content = document.querySelector('[data-mistakes-content]');
    if (loading) loading.hidden = false;
    if (content) content.hidden = true;
  }

  function showContent() {
    var loading = document.querySelector('[data-mistakes-loading]');
    var content = document.querySelector('[data-mistakes-content]');
    if (loading) loading.hidden = true;
    if (content) content.hidden = false;
  }

  function showError(message) {
    var loading = document.querySelector('[data-mistakes-loading]');
    if (!loading) return;
    loading.hidden = false;
    loading.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load mistakes</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '</div>';
  }

  function answerText(options, label) {
    if (!label) return '';
    var opt = (options || []).find(function (o) {
      return o.label === label;
    });
    return opt ? opt.text : '';
  }

  function renderMistakeCard(item) {
    var subjectName = item.subject && item.subject.name ? item.subject.name : '';
    var topicName = item.topic && item.topic.name ? item.topic.name : '';
    var badgeText = [subjectName, topicName].filter(Boolean).join(' · ') || 'General';

    var correctText = answerText(item.options, item.correctOption);
    var selectedText = answerText(item.options, item.selected);

    var subjectSlug = item.subject && item.subject.slug ? item.subject.slug : '';
    var topicSlug = item.topic && item.topic.slug ? item.topic.slug : '';

    var practiseHref = '/quiz?subject=' + encodeURIComponent(subjectSlug || '');
    if (topicSlug) practiseHref += '&topic=' + encodeURIComponent(topicSlug);

    var guidelineBadge = item.guideline
      ? '<span class="guideline-badge" title="Guideline: ' +
        escapeHtml(item.guideline) +
        '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>' +
        '<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' +
        '</svg>' +
        escapeHtml(item.guideline) +
        '</span>'
      : '';

    return (
      '<article class="mistake-card">' +
      '<header class="mistake-card__header">' +
      '<span class="mistake-card__badge">' +
      escapeHtml(badgeText) +
      '</span>' +
      guidelineBadge +
      '<span class="mistake-card__times">' +
      'Got wrong ' +
      (item.timesWrong || 1) +
      ' time' +
      ((item.timesWrong || 1) === 1 ? '' : 's') +
      '</span>' +
      '</header>' +
      '<p class="mistake-card__stem">' +
      escapeHtml(item.stem || '') +
      '</p>' +
      '<div class="mistake-card__answers">' +
      '<div class="mistake-answer mistake-answer--correct">' +
      '<span class="mistake-answer__label">Correct</span>' +
      '<span class="mistake-answer__text">' +
      escapeHtml(item.correctOption || '') +
      ' — ' +
      escapeHtml(correctText) +
      '</span>' +
      '</div>' +
      (item.selected
        ? '<div class="mistake-answer mistake-answer--selected">' +
          '<span class="mistake-answer__label">Your answer</span>' +
          '<span class="mistake-answer__text">' +
          escapeHtml(item.selected) +
          ' — ' +
          escapeHtml(selectedText) +
          '</span>' +
          '</div>'
        : '') +
      '</div>' +
      '<div class="mistake-card__explanation">' +
      '<strong>Explanation</strong>' +
      '<p>' +
      escapeHtml(item.explanation || 'No explanation available.') +
      '</p>' +
      '</div>' +
      '<div class="mistake-card__actions">' +
      (subjectSlug
        ? '<a href="' + practiseHref + '" class="btn btn-primary btn-sm">Practise this topic</a>'
        : '') +
      '</div>' +
      '</article>'
    );
  }

  function renderList(items, meta) {
    var list = document.querySelector('[data-mistakes-list]');
    var empty = document.querySelector('[data-mistakes-empty]');
    var count = document.querySelector('[data-mistakes-count]');

    if (!list) return;

    if (items.length === 0) {
      list.innerHTML = '';
      if (empty) empty.hidden = false;
      if (count) count.textContent = '';
      return;
    }

    if (empty) empty.hidden = true;
    list.innerHTML = items.map(renderMistakeCard).join('');

    if (count) {
      var totalMistakes = meta && meta.totalMistakes ? meta.totalMistakes : items.length;
      var unique = meta && meta.uniqueQuestions ? meta.uniqueQuestions : items.length;
      var parts = [];
      parts.push(unique + ' unique question' + (unique === 1 ? '' : 's'));
      parts.push(totalMistakes + ' total mistake' + (totalMistakes === 1 ? '' : 's'));
      count.textContent = parts.join(' · ');
    }
  }

  async function loadMistakes() {
    showLoading();
    try {
      var params = {};
      if (state.subject) params.subject = state.subject;
      if (state.topic) params.topic = state.topic;
      params.limit = 100;

      // Use direct fetch to get both data and meta
      var qs = new URLSearchParams();
      Object.keys(params).forEach(function (k) {
        if (params[k]) qs.set(k, params[k]);
      });
      var url = '/api/exams/mistakes' + (qs.toString() ? '?' + qs.toString() : '');

      var response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'X-Anonymous-Id':
            (window.MedPrep.storage && window.MedPrep.storage.getAnonymousId
              ? window.MedPrep.storage.getAnonymousId()
              : '') || '',
        },
        credentials: 'same-origin',
      });
      var json = await response.json();
      if (!response.ok) {
        throw new Error((json && json.error && json.error.message) || 'Request failed');
      }
      var items = Array.isArray(json.data) ? json.data : [];
      renderList(items, json.meta || {});
      showContent();
    } catch (err) {
      showError(err.message || 'Unknown error');
    }
  }

  async function loadSubjectsDropdown() {
    var select = document.querySelector('[data-filter-subject]');
    if (!select) return;
    try {
      var subjects = await api.get('/api/subjects');
      if (!Array.isArray(subjects)) return;
      var optionsHtml = subjects
        .map(function (s) {
          return '<option value="' + escapeHtml(s.slug) + '">' + escapeHtml(s.name) + '</option>';
        })
        .join('');
      select.insertAdjacentHTML('beforeend', optionsHtml);
    } catch (err) {
      // Non-fatal — subject filter just stays "All"
      console.warn('Could not load subjects for filter:', err.message);
    }
  }

  function wireFilters() {
    var subjectSel = document.querySelector('[data-filter-subject]');
    var topicInput = document.querySelector('[data-filter-topic]');
    var resetBtn = document.querySelector('[data-filter-reset]');

    if (subjectSel) {
      subjectSel.addEventListener('change', function () {
        state.subject = subjectSel.value || '';
        loadMistakes();
      });
    }

    if (topicInput) {
      var topicTimer = null;
      topicInput.addEventListener('input', function () {
        window.clearTimeout(topicTimer);
        topicTimer = window.setTimeout(function () {
          state.topic = topicInput.value.trim();
          loadMistakes();
        }, 300);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.subject = '';
        state.topic = '';
        if (subjectSel) subjectSel.value = '';
        if (topicInput) topicInput.value = '';
        loadMistakes();
      });
    }
  }

  function boot() {
    wireFilters();
    loadSubjectsDropdown();
    loadMistakes();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
