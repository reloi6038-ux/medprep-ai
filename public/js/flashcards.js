/**
 * public/js/flashcards.js
 * ---------------------------------------------------------------------------
 * Flashcard study UI. Loads cards from /api/flashcards (online) or from
 * cached bundles in IndexedDB (offline).
 *
 * Interactions:
 *   - Click card OR press Space to flip
 *   - Arrow keys ← / → navigate
 *   - Study mode (single big card) vs List view toggle
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;

  var state = {
    cards: [],
    currentIndex: 0,
    flipped: false,
    viewMode: 'study',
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
    var loading = document.querySelector('[data-flashcards-loading]');
    var content = document.querySelector('[data-flashcards-content]');
    var empty = document.querySelector('[data-flashcards-empty]');
    if (loading) loading.hidden = false;
    if (content) content.hidden = true;
    if (empty) empty.hidden = true;
  }

  function showContent() {
    var loading = document.querySelector('[data-flashcards-loading]');
    var content = document.querySelector('[data-flashcards-content]');
    var empty = document.querySelector('[data-flashcards-empty]');
    if (loading) loading.hidden = true;
    if (empty) empty.hidden = true;
    if (content) content.hidden = false;
  }

  function showEmpty() {
    var loading = document.querySelector('[data-flashcards-loading]');
    var content = document.querySelector('[data-flashcards-content]');
    var empty = document.querySelector('[data-flashcards-empty]');
    if (loading) loading.hidden = true;
    if (content) content.hidden = true;
    if (empty) empty.hidden = false;
  }

  function showError(message) {
    var loading = document.querySelector('[data-flashcards-loading]');
    if (!loading) return;
    loading.hidden = false;
    loading.innerHTML =
      '<div class="empty-state">' +
      '<h2 class="empty-state__title">Could not load flashcards</h2>' +
      '<p class="empty-state__body">' +
      escapeHtml(message) +
      '</p>' +
      '<p style="margin-top:1rem;">' +
      '<button type="button" class="btn btn-primary" data-retry>Retry</button>' +
      '</p>' +
      '</div>';
    var retry = loading.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', loadCards);
  }

  function renderStudyCard() {
    var card = state.cards[state.currentIndex];
    if (!card) return;

    var flipEl = document.querySelector('[data-flashcard]');
    var frontEl = document.querySelector('[data-flashcard-front]');
    var backEl = document.querySelector('[data-flashcard-back]');
    var posEl = document.querySelector('[data-flashcard-position]');
    var totEl = document.querySelector('[data-flashcard-total]');

    if (flipEl) flipEl.classList.toggle('flashcard--flipped', state.flipped);
    if (frontEl) frontEl.textContent = card.front || '—';
    if (backEl) backEl.textContent = card.back || '—';
    if (posEl) posEl.textContent = String(state.currentIndex + 1);
    if (totEl) totEl.textContent = String(state.cards.length);

    var prev = document.querySelector('[data-flashcard-prev]');
    var next = document.querySelector('[data-flashcard-next]');
    if (prev) prev.disabled = state.currentIndex === 0;
    if (next) next.disabled = state.currentIndex === state.cards.length - 1;
  }

  function renderListView() {
    var container = document.querySelector('[data-flashcard-list]');
    if (!container) return;
    container.innerHTML = state.cards
      .map(function (card) {
        var tags = Array.isArray(card.tags) ? card.tags : [];
        return (
          '<article class="flashcard-item">' +
          '<p class="flashcard-item__front">' +
          escapeHtml(card.front || '') +
          '</p>' +
          '<p class="flashcard-item__back">' +
          escapeHtml(card.back || '') +
          '</p>' +
          '<div class="flashcard-item__meta">' +
          (card.difficulty ? '<span>Difficulty: ' + escapeHtml(card.difficulty) + '</span>' : '') +
          (tags.length ? '<span>Tags: ' + escapeHtml(tags.join(', ')) + '</span>' : '') +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function render() {
    var countEl = document.querySelector('[data-flashcards-count]');
    if (countEl) {
      countEl.textContent =
        state.cards.length === 1 ? '1 flashcard' : state.cards.length + ' flashcards';
    }

    var studyEl = document.querySelector('[data-flashcard-study]');
    var listEl = document.querySelector('[data-flashcard-list]');

    if (state.viewMode === 'list') {
      if (studyEl) studyEl.hidden = true;
      if (listEl) listEl.hidden = false;
      renderListView();
    } else {
      if (studyEl) studyEl.hidden = false;
      if (listEl) listEl.hidden = true;
      if (state.cards.length === 0) {
        showEmpty();
        return;
      }
      renderStudyCard();
    }
  }

  function flip() {
    state.flipped = !state.flipped;
    renderStudyCard();
  }

  function navigate(delta) {
    var next = state.currentIndex + delta;
    if (next < 0 || next >= state.cards.length) return;
    state.currentIndex = next;
    state.flipped = false;
    renderStudyCard();
  }

  async function loadCards() {
    showLoading();

    var subjectSelect = document.querySelector('[data-filter-subject]');
    var topicInput = document.querySelector('[data-filter-topic]');
    var subject = subjectSelect ? subjectSelect.value : '';
    var topic = topicInput ? topicInput.value.trim() : '';

    var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    try {
      var cards = [];

      if (isOffline) {
        cards = await loadFromCache(subject, topic);
      } else {
        try {
          var params = { limit: 200 };
          if (subject) params.subject = subject;
          if (topic) params.topic = topic;
          cards = await api.get('/api/flashcards', params);
          if (!Array.isArray(cards)) cards = [];
        } catch (apiErr) {
          // Fall back to cache if API fails
          console.warn('Flashcard API failed, using cache:', apiErr.message);
          cards = await loadFromCache(subject, topic);
        }
      }

      state.cards = cards;
      state.currentIndex = 0;
      state.flipped = false;

      if (cards.length === 0) {
        showEmpty();
      } else {
        showContent();
        render();
      }
    } catch (err) {
      showError(err.message || 'Unknown error');
    }
  }

  async function loadFromCache(subject, topic) {
    if (!window.MedPrep.idb) return [];
    try {
      if (subject) {
        var cached = await window.MedPrep.idb.getFlashcards(subject, topic || null);
        return cached;
      }
      var all = await window.MedPrep.idb.getAllCachedFlashcards();
      return all.map(function (item) {
        return item.card;
      });
    } catch (err) {
      console.warn('Cache read failed:', err.message);
      return [];
    }
  }

  function wireControls() {
    var flipEl = document.querySelector('[data-flashcard]');
    if (flipEl) flipEl.addEventListener('click', flip);

    var flipBtn = document.querySelector('[data-flashcard-flip]');
    if (flipBtn) flipBtn.addEventListener('click', flip);

    var prevBtn = document.querySelector('[data-flashcard-prev]');
    if (prevBtn)
      prevBtn.addEventListener('click', function () {
        navigate(-1);
      });

    var nextBtn = document.querySelector('[data-flashcard-next]');
    if (nextBtn)
      nextBtn.addEventListener('click', function () {
        navigate(1);
      });

    var studyBtn = document.querySelector('[data-view-study]');
    if (studyBtn)
      studyBtn.addEventListener('click', function () {
        state.viewMode = 'study';
        render();
      });

    var listBtn = document.querySelector('[data-view-list]');
    if (listBtn)
      listBtn.addEventListener('click', function () {
        state.viewMode = 'list';
        render();
      });

    var loadBtn = document.querySelector('[data-load-cards]');
    if (loadBtn) loadBtn.addEventListener('click', loadCards);
  }

  function wireKeyboard() {
    document.addEventListener('keydown', function (e) {
      if (state.viewMode !== 'study') return;
      if (state.cards.length === 0) return;

      // Don't hijack keys when an input is focused
      var tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        flip();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigate(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigate(1);
      }
    });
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
      console.warn('Could not load subjects for filter:', err.message);
    }
  }

  function boot() {
    wireControls();
    wireKeyboard();
    loadSubjectsDropdown();
    loadCards();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
