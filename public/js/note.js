/**
 * public/js/note.js
 * ---------------------------------------------------------------------------
 * Single note reader. Reads /notes/:idOrSlug from the URL path, fetches
 * /api/revision-notes/:idOrSlug (or from IDB cache), renders markdown.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;
  var markdown = MedPrep.markdown;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSlugFromPath() {
    var parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0] === 'notes') {
      return decodeURIComponent(parts[1]);
    }
    return null;
  }

  function showLoading() {
    var loading = document.querySelector('[data-note-loading]');
    var article = document.querySelector('[data-note-article]');
    if (loading) loading.hidden = false;
    if (article) article.hidden = true;
  }

  function showArticle() {
    var loading = document.querySelector('[data-note-loading]');
    var article = document.querySelector('[data-note-article]');
    if (loading) loading.hidden = true;
    if (article) article.hidden = false;
  }

  function showError(title, message) {
    var loading = document.querySelector('[data-note-loading]');
    if (!loading) return;
    loading.hidden = false;
    loading.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">' +
      escapeHtml(title) +
      '</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '<p style="margin-top:1rem;">' +
      '<a href="/notes" class="btn btn-primary">Back to notes</a>' +
      '</p>' +
      '</div>';
  }

  async function loadFromCache(slug) {
    if (!window.MedPrep.idb) return null;
    try {
      var all = await window.MedPrep.idb.getAllCachedNotes();
      var match = all.find(function (item) {
        return item.note.slug === slug || item.note._id === slug;
      });
      return match ? match.note : null;
    } catch {
      return null;
    }
  }

  function renderNote(note) {
    var bc = document.querySelector('[data-breadcrumb-note]');
    if (bc) bc.textContent = note.title || 'Note';

    var subjectEl = document.querySelector('[data-note-subject]');
    if (subjectEl) {
      subjectEl.textContent = note.subject && note.subject.name ? note.subject.name : '';
      subjectEl.hidden = !subjectEl.textContent;
    }

    var topicEl = document.querySelector('[data-note-topic]');
    if (topicEl) {
      topicEl.textContent = note.topic && note.topic.name ? '· ' + note.topic.name : '';
    }

    var titleEl = document.querySelector('[data-note-title]');
    if (titleEl) titleEl.textContent = note.title || 'Untitled note';

    var summaryEl = document.querySelector('[data-note-summary]');
    if (summaryEl) {
      summaryEl.textContent = note.summary || '';
      summaryEl.hidden = !note.summary;
    }

    var contentEl = document.querySelector('[data-note-content]');
    if (contentEl) {
      if (markdown && markdown.render) {
        contentEl.innerHTML = markdown.render(note.content || '');
      } else {
        contentEl.innerHTML = '<p>' + escapeHtml(note.content || '') + '</p>';
      }
    }

    var keyPoints = Array.isArray(note.keyPoints) ? note.keyPoints : [];
    var keyPointsSection = document.querySelector('[data-note-keypoints]');
    var keyPointsList = document.querySelector('[data-note-keypoints-list]');
    if (keyPointsSection && keyPointsList && keyPoints.length > 0) {
      keyPointsList.innerHTML = keyPoints
        .map(function (kp) {
          return '<li>' + escapeHtml(kp) + '</li>';
        })
        .join('');
      keyPointsSection.hidden = false;
    }

    document.title = (note.title || 'Note') + ' — MedPrep AI';
    showArticle();

    // Scroll to top after loading
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function loadNote() {
    showLoading();
    var slug = getSlugFromPath();
    if (!slug) {
      showError('Note not specified', 'The URL does not contain a note identifier.');
      return;
    }

    // Try offline first if there's no connectivity
    var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    try {
      var note = null;

      if (isOffline) {
        note = await loadFromCache(slug);
        if (!note) {
          showError(
            'Note not available offline',
            'Download the subject bundle from its page to read this note offline.'
          );
          return;
        }
      } else {
        try {
          note = await api.get('/api/revision-notes/' + encodeURIComponent(slug));
        } catch (apiErr) {
          // Try cache as fallback
          if (apiErr && apiErr.status === 404) {
            var cached = await loadFromCache(slug);
            if (cached) {
              note = cached;
            } else {
              showError('Note not found', 'This note does not exist. It may have been removed.');
              return;
            }
          } else {
            throw apiErr;
          }
        }
      }

      if (!note) {
        showError('Note not found', 'Could not load the note.');
        return;
      }

      renderNote(note);
    } catch (err) {
      showError('Could not load note', (err && err.message) || 'Something went wrong.');
    }
  }

  function boot() {
    loadNote();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
