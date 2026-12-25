/**
 * public/js/flashcards.js
 * ---------------------------------------------------------------------------
 * Flashcard study UI with SM-2 spaced repetition (Phase 26.9).
 *
 * Workflow:
 *   1. Load cards (from API online, or from IDB bundle cache offline)
 *   2. Load SM-2 state for each card from IDB
 *   3. Compute due set: cards with no state OR dueAt <= now
 *   4. User picks a tab: "Review due" (default) or "All cards"
 *   5. On "Review due": flip → rate → save state → auto-advance
 *   6. On "All cards": flip → optionally rate → next card
 *
 * Rating buttons show the next interval for each quality, so the user knows
 * the consequence before clicking.
 *
 * Depends on: storage.js, api.js, idb.js, offline.js, chrome.js, sm2.js
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;
  var sm2 = MedPrep.sm2;

  var state = {
    allCards: [],
    visibleCards: [],
    currentIndex: 0,
    flipped: false,
    viewMode: 'study',
    tab: 'due', // 'due' or 'all'
    states: new Map(), // cardId -> SM-2 state
    rated: false, // whether the current card has been rated this visit
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- visibility helpers ----------

  function showLoading() {
    setHidden('[data-flashcards-loading]', false);
    setHidden('[data-flashcards-content]', true);
    setHidden('[data-flashcards-empty]', true);
  }

  function showContent() {
    setHidden('[data-flashcards-loading]', true);
    setHidden('[data-flashcards-empty]', true);
    setHidden('[data-flashcards-content]', false);
  }

  function showEmpty() {
    setHidden('[data-flashcards-loading]', true);
    setHidden('[data-flashcards-content]', true);
    setHidden('[data-flashcards-empty]', false);
  }

  function setHidden(selector, hidden) {
    var el = document.querySelector(selector);
    if (el) el.hidden = hidden;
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

  // ---------- SM-2 state helpers ----------

  function getCardState(cardId) {
    return state.states.get(String(cardId)) || null;
  }

  function isCardDue(cardId) {
    var s = getCardState(cardId);
    if (sm2 && sm2.isDue) return sm2.isDue(s);
    if (!s || !s.dueAt) return true;
    return new Date(s.dueAt).getTime() <= Date.now();
  }

  function computeVisibleCards() {
    if (state.tab === 'due') {
      return state.allCards.filter(function (c) {
        return isCardDue(c._id);
      });
    }
    return state.allCards.slice();
  }

  function updateCounts() {
    var dueCount = state.allCards.filter(function (c) {
      return isCardDue(c._id);
    }).length;

    var dueEl = document.querySelector('[data-due-count]');
    var allEl = document.querySelector('[data-all-count]');
    if (dueEl) dueEl.textContent = String(dueCount);
    if (allEl) allEl.textContent = String(state.allCards.length);

    var countEl = document.querySelector('[data-flashcards-count]');
    if (countEl) {
      var shown = state.visibleCards.length;
      if (state.tab === 'due') {
        countEl.textContent =
          shown === 0
            ? 'No cards due for review'
            : shown + ' card' + (shown === 1 ? '' : 's') + ' due for review';
      } else {
        countEl.textContent =
          state.allCards.length === 1 ? '1 flashcard' : state.allCards.length + ' flashcards';
      }
    }
  }

  async function loadStatesFromIDB() {
    state.states = new Map();
    try {
      if (
        typeof window === 'undefined' ||
        !window.MedPrep ||
        !window.MedPrep.idb ||
        !window.MedPrep.idb.listCardStates
      ) {
        return;
      }
      var all = await window.MedPrep.idb.listCardStates();
      if (Array.isArray(all)) {
        all.forEach(function (s) {
          if (s && s.cardId) state.states.set(String(s.cardId), s);
        });
      }
    } catch (err) {
      console.warn('[flashcards] Could not load card states:', err.message);
    }
  }

  async function saveCardState(cardId, newState) {
    state.states.set(String(cardId), newState);
    try {
      if (
        typeof window !== 'undefined' &&
        window.MedPrep &&
        window.MedPrep.idb &&
        window.MedPrep.idb.saveCardState
      ) {
        await window.MedPrep.idb.saveCardState(newState);
      }
    } catch (err) {
      console.warn('[flashcards] Could not save card state:', err.message);
    }
  }

  // ---------- render: study card ----------

  function renderStudyCard() {
    var card = state.visibleCards[state.currentIndex];
    var studyEl = document.querySelector('[data-flashcard-study]');
    var caughtUp = document.querySelector('[data-caught-up]');
    var flipEl = document.querySelector('[data-flashcard]');
    var frontEl = document.querySelector('[data-flashcard-front]');
    var backEl = document.querySelector('[data-flashcard-back]');
    var posEl = document.querySelector('[data-flashcard-position]');
    var totEl = document.querySelector('[data-flashcard-total]');

    // "All caught up" state
    if (!card) {
      if (studyEl) studyEl.hidden = true;
      if (caughtUp) caughtUp.hidden = false;
      return;
    }

    if (studyEl) studyEl.hidden = false;
    if (caughtUp) caughtUp.hidden = true;

    if (flipEl) flipEl.classList.toggle('flashcard--flipped', state.flipped);
    if (frontEl) frontEl.textContent = card.front || '—';
    if (backEl) backEl.textContent = card.back || '—';
    if (posEl) posEl.textContent = String(state.currentIndex + 1);
    if (totEl) totEl.textContent = String(state.visibleCards.length);

    var prev = document.querySelector('[data-flashcard-prev]');
    var next = document.querySelector('[data-flashcard-next]');
    if (prev) prev.disabled = state.currentIndex === 0;
    if (next) next.disabled = state.currentIndex === state.visibleCards.length - 1;

    // Rating buttons: show only after flip and when the current card hasn't been rated yet
    updateRatingVisibility(card);
    updateRatingIntervals(card);
  }

  function updateRatingVisibility(card) {
    var ratingEl = document.querySelector('[data-flashcard-rating]');
    if (!ratingEl) return;
    if (!card || !state.flipped || state.rated) {
      ratingEl.hidden = true;
    } else {
      ratingEl.hidden = false;
    }
  }

  function updateRatingIntervals(card) {
    if (!sm2 || !sm2.rate) return;
    if (!card) return;
    var currentState = getCardState(card._id);
    [1, 3, 4, 5].forEach(function (q) {
      var el = document.querySelector('[data-rate-interval="' + q + '"]');
      if (!el) return;
      var preview = sm2.rate(currentState, q);
      el.textContent = preview.interval === 1 ? '1d' : preview.interval + 'd';
    });
  }

  // ---------- render: list view ----------

  function renderListView() {
    var container = document.querySelector('[data-flashcard-list]');
    if (!container) return;
    container.innerHTML = state.visibleCards
      .map(function (card) {
        var tags = Array.isArray(card.tags) ? card.tags : [];
        var cardState = getCardState(card._id);
        var due = isCardDue(card._id);
        var statsBadge = '';
        if (cardState) {
          var desc = sm2 && sm2.describeInterval ? sm2.describeInterval(cardState) : '';
          statsBadge =
            '<div class="flashcard-item__stats">' +
            '<span class="flashcard-item__stats-badge ' +
            (due ? 'flashcard-item__stats-badge--due' : 'flashcard-item__stats-badge--scheduled') +
            '">' +
            escapeHtml(desc) +
            '</span>' +
            '<span class="flashcard-item__stats-badge">' +
            (cardState.totalReviews || 0) +
            ' reviews</span>' +
            '</div>';
        } else {
          statsBadge =
            '<div class="flashcard-item__stats">' +
            '<span class="flashcard-item__stats-badge flashcard-item__stats-badge--due">new · due now</span>' +
            '</div>';
        }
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
          statsBadge +
          '</article>'
        );
      })
      .join('');
  }

  // ---------- render dispatcher ----------

  function render() {
    updateCounts();

    var studyEl = document.querySelector('[data-flashcard-study]');
    var listEl = document.querySelector('[data-flashcard-list]');
    var caughtUp = document.querySelector('[data-caught-up]');

    if (state.viewMode === 'list') {
      if (studyEl) studyEl.hidden = true;
      if (listEl) listEl.hidden = false;
      if (caughtUp) caughtUp.hidden = true;
      renderListView();
    } else {
      if (listEl) listEl.hidden = true;
      renderStudyCard();
    }
  }

  // ---------- actions ----------

  function flip() {
    state.flipped = !state.flipped;
    renderStudyCard();
  }

  function navigate(delta) {
    var next = state.currentIndex + delta;
    if (next < 0 || next >= state.visibleCards.length) return;
    state.currentIndex = next;
    state.flipped = false;
    state.rated = false;
    renderStudyCard();
  }

  function switchTab(newTab) {
    if (state.tab === newTab) return;
    state.tab = newTab;

    document.querySelectorAll('[data-review-tab]').forEach(function (t) {
      var active = t.getAttribute('data-review-tab') === newTab;
      t.classList.toggle('flashcard-tab--active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    state.visibleCards = computeVisibleCards();
    state.currentIndex = 0;
    state.flipped = false;
    state.rated = false;
    render();
  }

  async function rateCurrentCard(quality) {
    var card = state.visibleCards[state.currentIndex];
    if (!card) return;
    if (!sm2 || !sm2.rate) return;

    var prevState = getCardState(card._id);
    var newState = sm2.rate(prevState, quality);
    newState.cardId = String(card._id);

    await saveCardState(card._id, newState);

    // Increment the flashcard counter (used by achievements)
    if (window.MedPrep && window.MedPrep.achievements) {
      try {
        window.MedPrep.achievements.incrementCount('flashcardsReviewed', 1);
      } catch (_) {
        /* ignore */
      }
    }

    state.rated = true;
    updateRatingVisibility(card);

    // In Due mode → auto-advance to next due card
    if (state.tab === 'due') {
      // Recompute visible cards — the rated card may no longer be due
      var ratedCardId = card._id;
      var oldIndex = state.currentIndex;
      state.visibleCards = computeVisibleCards();

      // Find where to go next: try to stay near the previous index
      var stillVisible = state.visibleCards.findIndex(function (c) {
        return c._id === ratedCardId;
      });
      if (stillVisible !== -1) {
        state.currentIndex = stillVisible;
      } else {
        // Card dropped out of due list — take the card that's now at the same index
        state.currentIndex = Math.min(oldIndex, Math.max(0, state.visibleCards.length - 1));
      }
      state.flipped = false;
      state.rated = false;
      render();
    } else {
      // In All mode — stay on current card until user clicks Next
      render();
    }

    // Check for newly-earned flashcard achievement
    if (window.MedPrep && window.MedPrep.achievementsUI) {
      try {
        window.MedPrep.achievementsUI.watch(
          { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
          {}
        );
      } catch (achErr) {
        console.warn('[flashcards] achievements check failed:', achErr.message);
      }
    }
  }

  // ---------- load ----------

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
          console.warn('Flashcard API failed, using cache:', apiErr.message);
          cards = await loadFromCache(subject, topic);
        }
      }

      // Load custom flashcards saved from the AI Assistant — only when no
      // subject filter is active (custom cards have no real subject).
      if (!subject) {
        try {
          var customCards = await loadCustomCards();
          if (customCards.length > 0) {
            cards = cards.concat(customCards);
          }
        } catch (customErr) {
          console.warn('[flashcards] Custom cards failed:', customErr.message);
        }
      }

      state.allCards = cards;
      await loadStatesFromIDB();

      // Auto-select tab: prefer 'due' if there are due cards, else 'all'
      var dueCount = cards.filter(function (c) {
        return isCardDue(c._id);
      }).length;
      state.tab = dueCount > 0 ? 'due' : 'all';

      document.querySelectorAll('[data-review-tab]').forEach(function (t) {
        var active = t.getAttribute('data-review-tab') === state.tab;
        t.classList.toggle('flashcard-tab--active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      state.visibleCards = computeVisibleCards();
      state.currentIndex = 0;
      state.flipped = false;
      state.rated = false;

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

  async function loadCustomCards() {
    try {
      if (
        typeof window === 'undefined' ||
        !window.MedPrep ||
        !window.MedPrep.idb ||
        !window.MedPrep.idb.listCustomFlashcards
      ) {
        return [];
      }
      var all = await window.MedPrep.idb.listCustomFlashcards();
      if (!Array.isArray(all)) return [];
      return all.map(function (c) {
        return {
          _id: c.id,
          front: c.front,
          back: c.back,
          difficulty: 'intermediate',
          source: 'assistant',
          tags: ['ai-assistant'],
        };
      });
    } catch (err) {
      console.warn('[flashcards] Could not load custom cards:', err.message);
      return [];
    }
  }

  async function loadFromCache(subject, topic) {
    if (!window.MedPrep || !window.MedPrep.idb) return [];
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

  // ---------- wiring ----------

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

    // Rating buttons
    document.querySelectorAll('[data-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var quality = parseInt(btn.getAttribute('data-rate'), 10);
        if (Number.isFinite(quality)) rateCurrentCard(quality);
      });
    });

    // Review tabs
    document.querySelectorAll('[data-review-tab]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var tabName = tab.getAttribute('data-review-tab');
        if (tabName) switchTab(tabName);
      });
    });

    // "Browse all cards" button in caught-up state
    var switchAll = document.querySelector('[data-switch-to-all]');
    if (switchAll)
      switchAll.addEventListener('click', function () {
        switchTab('all');
      });
  }

  function wireKeyboard() {
    if (!window.MedPrep || !window.MedPrep.shortcuts) return;

    // Only fire shortcuts while in study mode with cards loaded
    var inStudyMode = function () {
      return state.viewMode === 'study' && state.visibleCards.length > 0;
    };

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: 'Space',
      label: 'Flip card',
      description: 'Reveal the answer side',
      when: inStudyMode,
      handler: function (e) {
        e.preventDefault();
        flip();
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: 'ArrowLeft',
      label: 'Previous card',
      description: 'Go back to the previous flashcard',
      when: inStudyMode,
      handler: function (e) {
        e.preventDefault();
        navigate(-1);
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: 'ArrowRight',
      label: 'Next card',
      description: 'Advance to the next flashcard',
      when: inStudyMode,
      handler: function (e) {
        e.preventDefault();
        navigate(1);
      },
    });

    // Rating shortcuts — only active when flipped and not yet rated
    var canRate = function () {
      return inStudyMode() && state.flipped && !state.rated;
    };

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: '1',
      label: 'Rate: Again',
      description: 'Reset and review again tomorrow',
      when: canRate,
      handler: function (e) {
        e.preventDefault();
        rateCurrentCard(1);
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: '2',
      label: 'Rate: Hard',
      description: 'Passed with difficulty',
      when: canRate,
      handler: function (e) {
        e.preventDefault();
        rateCurrentCard(3);
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: '3',
      label: 'Rate: Good',
      description: 'Passed normally',
      when: canRate,
      handler: function (e) {
        e.preventDefault();
        rateCurrentCard(4);
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Flashcards',
      keys: '4',
      label: 'Rate: Easy',
      description: 'Passed easily — longer interval',
      when: canRate,
      handler: function (e) {
        e.preventDefault();
        rateCurrentCard(5);
      },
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


