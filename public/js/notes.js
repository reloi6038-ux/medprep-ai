/**
 * public/js/notes.js
 * ---------------------------------------------------------------------------
 * Notes list page. Loads from /api/revision-notes or the offline IDB cache.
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

  function showLoading() {
    var loading = document.querySelector('[data-notes-loading]');
    var content = document.querySelector('[data-notes-content]');
    var empty = document.querySelector('[data-notes-empty]');
    if (loading) loading.hidden = false;
    if (content) content.hidden = true;
    if (empty) empty.hidden = true;
  }

  function showContent() {
    var loading = document.querySelector('[data-notes-loading]');
    var content = document.querySelector('[data-notes-content]');
    var empty = document.querySelector('[data-notes-empty]');
    if (loading) loading.hidden = true;
    if (empty) empty.hidden = true;
    if (content) content.hidden = false;
  }

  function showEmpty() {
    var loading = document.querySelector('[data-notes-loading]');
    var content = document.querySelector('[data-notes-content]');
    var empty = document.querySelector('[data-notes-empty]');
    if (loading) loading.hidden = true;
    if (content) content.hidden = true;
    if (empty) empty.hidden = false;
  }

  function showError(message) {
    var loading = document.querySelector('[data-notes-loading]');
    if (!loading) return;
    loading.hidden = false;
    loading.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load notes</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '</div>';
  }

  function renderNotes(notes) {
    var countEl = document.querySelector('[data-notes-count]');
    var listEl = document.querySelector('[data-notes-list]');
    if (!listEl) return;

    if (countEl) {
      countEl.textContent = notes.length === 1 ? '1 note' : notes.length + ' notes';
    }

    listEl.innerHTML = notes
      .map(function (n) {
        var subjectName = n.subject && n.subject.name ? n.subject.name : '';
        var topicName = n.topic && n.topic.name ? n.topic.name : '';
        var slug = n.slug || n._id || '';
        var href = '/notes/' + encodeURIComponent(slug);
        var words = n.wordCount || 0;
        var summary = n.summary || '';
        return (
          '<li>' +
          '<a class="note-item" href="' +
          href +
          '">' +
          '<h3 class="note-item__title">' +
          escapeHtml(n.title || 'Untitled') +
          '</h3>' +
          (summary ? '<p class="note-item__summary">' + escapeHtml(summary) + '</p>' : '') +
          '<div class="note-item__meta">' +
          (subjectName
            ? '<span class="note-item__badge">' + escapeHtml(subjectName) + '</span>'
            : '') +
          (topicName ? '<span>' + escapeHtml(topicName) + '</span>' : '') +
          (words ? '<span class="note-item__wordcount">' + words + ' words</span>' : '') +
          '</div>' +
          '</a>' +
          '</li>'
        );
      })
      .join('');
  }

  async function loadFromCache(subject, topic) {
    if (!window.MedPrep.idb) return [];
    try {
      if (subject) {
        return await window.MedPrep.idb.getNotes(subject, topic || null);
      }
      var all = await window.MedPrep.idb.getAllCachedNotes();
      return all.map(function (item) {
        return item.note;
      });
    } catch (err) {
      console.warn('Cache read failed:', err.message);
      return [];
    }
  }

  async function loadNotes() {
    showLoading();

    var subjectSelect = document.querySelector('[data-filter-subject]');
    var topicInput = document.querySelector('[data-filter-topic]');
    var subject = subjectSelect ? subjectSelect.value : '';
    var topic = topicInput ? topicInput.value.trim() : '';

    var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    try {
      var notes = [];

      if (isOffline) {
        notes = await loadFromCache(subject, topic);
      } else {
        try {
          var params = { limit: 50 };
          if (subject) params.subject = subject;
          if (topic) params.topic = topic;
          notes = await api.get('/api/revision-notes', params);
          if (!Array.isArray(notes)) notes = [];
        } catch (apiErr) {
          console.warn('Notes API failed, using cache:', apiErr.message);
          notes = await loadFromCache(subject, topic);
        }
      }

      if (notes.length === 0) {
        showEmpty();
      } else {
        renderNotes(notes);
        showContent();
      }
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
      console.warn('Could not load subjects:', err.message);
    }
  }

  function wireControls() {
    var loadBtn = document.querySelector('[data-load-notes]');
    if (loadBtn) loadBtn.addEventListener('click', loadNotes);
  }

  function boot() {
    wireControls();
    loadSubjectsDropdown();
    loadNotes();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
