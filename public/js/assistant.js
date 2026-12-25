/**
 * public/js/assistant.js
 * ---------------------------------------------------------------------------
 * AI revision assistant chat with enhancements (Phase 26.10):
 *   - Regenerate answer (re-call /api/ai/ask with bypassCache)
 *   - Save as flashcard (persist Q&A to IDB customFlashcards store)
 *   - "Quiz me on this" (inline MCQ quiz via /api/ai/quiz-me)
 *
 * Depends on: storage.js, api.js, markdown.js, chrome.js, idb.js
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var api = MedPrep.api;
  var markdown = MedPrep.markdown;

  var STORAGE_KEY = 'medprep.assistant.history';
  var MAX_HISTORY = 20;

  var state = {
    messages: [],
    isAsking: false,
  };

  // ---------- persistence ----------

  function loadHistory() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (m) {
        return m && typeof m === 'object' && typeof m.role === 'string';
      });
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try {
      var recent = state.messages.slice(-MAX_HISTORY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch {
      /* quota or privacy mode */
    }
  }

  function clearHistory() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    state.messages = [];
    renderMessages();
  }

  // ---------- helpers ----------

  function escapeHtml(str) {
    return markdown && markdown.escapeHtml
      ? markdown.escapeHtml(str)
      : String(str).replace(/[&<>"']/g, function (c) {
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

  function showToast(message, type) {
    if (window.MedPrep && window.MedPrep.toast) {
      window.MedPrep.toast.show({
        type: type || 'info',
        message: message,
      });
    }
  }

  // ---------- rendering ----------

  function renderUserMessage(msg) {
    return (
      '<div class="chat-message chat-message--user">' +
      '<div class="chat-bubble chat-bubble--user">' +
      escapeHtml(msg.content) +
      '</div>' +
      '</div>'
    );
  }

  function renderToolbar(msgIndex) {
    return (
      '<div class="assistant-toolbar" data-toolbar="' +
      msgIndex +
      '">' +
      '<button type="button" class="assistant-toolbar__btn" data-msg-action="regenerate" data-msg-index="' +
      msgIndex +
      '" title="Get a fresh answer">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M23 4v6h-6M1 20v-6h6"/>' +
      '<path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>' +
      '</svg>' +
      'Regenerate' +
      '</button>' +
      '<button type="button" class="assistant-toolbar__btn" data-msg-action="save-flashcard" data-msg-index="' +
      msgIndex +
      '" title="Save this Q&A as a flashcard">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>' +
      '<path d="M17 21v-8H7v8M7 3v5h8"/>' +
      '</svg>' +
      'Save as flashcard' +
      '</button>' +
      '<button type="button" class="assistant-toolbar__btn" data-msg-action="quiz-me" data-msg-index="' +
      msgIndex +
      '" title="Quiz me on this topic">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>' +
      '</svg>' +
      'Quiz me' +
      '</button>' +
      '</div>'
    );
  }

  function renderInlineQuiz(msg, msgIndex) {
    if (!msg.quiz) return '';

    if (msg.quiz.state === 'loading') {
      return (
        '<div class="inline-quiz inline-quiz--loading">' +
        '<span class="inline-quiz__spinner" aria-hidden="true"></span>' +
        'Generating quiz questions…' +
        '</div>'
      );
    }

    if (msg.quiz.state === 'error') {
      return (
        '<div class="inline-quiz inline-quiz--error">' +
        '<p>Could not generate quiz: ' +
        escapeHtml(msg.quiz.error || 'unknown error') +
        '</p>' +
        '</div>'
      );
    }

    var qs = msg.quiz.questions || [];
    if (qs.length === 0) return '';

    var html = '<div class="inline-quiz" data-inline-quiz="' + msgIndex + '">';
    html += '<div class="inline-quiz__header">';
    html +=
      '<span class="inline-quiz__title">Quick quiz — ' +
      qs.length +
      ' question' +
      (qs.length === 1 ? '' : 's') +
      '</span>';
    html +=
      '<button type="button" class="inline-quiz__close" data-quiz-close data-msg-index="' +
      msgIndex +
      '" aria-label="Close quiz">×</button>';
    html += '</div>';

    qs.forEach(function (q, i) {
      var isRevealed = msg.quiz.revealed && msg.quiz.revealed[i];
      var userAnswer = msg.quiz.answers ? msg.quiz.answers[i] : null;

      html += '<div class="inline-quiz__question" data-quiz-qindex="' + i + '">';
      html +=
        '<p class="inline-quiz__stem"><strong>Q' +
        (i + 1) +
        '.</strong> ' +
        escapeHtml(q.stem) +
        '</p>';
      html += '<div class="inline-quiz__options">';

      q.options.forEach(function (opt) {
        var cls = 'inline-quiz__option';
        if (isRevealed) {
          if (opt.label === q.correctOption) cls += ' inline-quiz__option--correct';
          else if (opt.label === userAnswer) cls += ' inline-quiz__option--wrong';
        } else if (opt.label === userAnswer) {
          cls += ' inline-quiz__option--selected';
        }

        html +=
          '<button type="button" class="' +
          cls +
          '" ' +
          'data-quiz-option="' +
          escapeHtml(opt.label) +
          '" ' +
          'data-quiz-qindex="' +
          i +
          '" ' +
          'data-msg-index="' +
          msgIndex +
          '"' +
          (isRevealed ? ' disabled' : '') +
          '>' +
          '<span class="inline-quiz__option-letter">' +
          escapeHtml(opt.label) +
          '</span>' +
          '<span class="inline-quiz__option-text">' +
          escapeHtml(opt.text) +
          '</span>' +
          '</button>';
      });

      html += '</div>';

      if (isRevealed) {
        var isCorrect = userAnswer === q.correctOption;
        html +=
          '<div class="inline-quiz__feedback inline-quiz__feedback--' +
          (isCorrect ? 'correct' : 'wrong') +
          '">' +
          '<strong>' +
          (isCorrect ? '✓ Correct' : '✗ Incorrect') +
          '</strong> — ' +
          'the answer is <strong>' +
          escapeHtml(q.correctOption) +
          '</strong>. ' +
          escapeHtml(q.explanation) +
          '</div>';
      }

      html += '</div>';
    });

    html += '</div>';
    return html;
  }

  function renderAssistantMessage(msg, msgIndex) {
    var bubbleClass = 'chat-bubble chat-bubble--assistant';
    if (msg.isError) bubbleClass += ' chat-bubble--error';
    if (msg.regenerating) bubbleClass += ' chat-bubble--regenerating';

    var html = '<div class="chat-message chat-message--assistant">';
    html += '<div class="assistant-message-wrap">';
    html += '<div class="' + bubbleClass + '">';

    if (msg.isError) {
      html += escapeHtml(msg.content);
    } else if (msg.regenerating) {
      html += '<span class="chat-bubble__spinner" aria-hidden="true"></span> Regenerating…';
    } else {
      html += markdown.render(msg.content || '');

      if (Array.isArray(msg.keyPoints) && msg.keyPoints.length > 0) {
        html += '<div class="chat-keypoints">';
        html += '<p class="chat-keypoints__title">Key points</p>';
        html += '<ul>';
        msg.keyPoints.forEach(function (kp) {
          html += '<li>' + escapeHtml(kp) + '</li>';
        });
        html += '</ul>';
        html += '</div>';
      }

      if (Array.isArray(msg.relatedTopics) && msg.relatedTopics.length > 0) {
        html += '<div class="chat-related">';
        html += '<p class="chat-related__label">Related</p>';
        msg.relatedTopics.forEach(function (topic) {
          html +=
            '<button type="button" class="chat-related-chip" data-related-topic="' +
            escapeHtml(topic) +
            '">' +
            escapeHtml(topic) +
            '</button>';
        });
        html += '</div>';
      }
    }

    html += '</div>';

    // Toolbar only on non-error, non-regenerating messages
    if (!msg.isError && !msg.regenerating) {
      html += renderToolbar(msgIndex);
    }

    // Inline quiz (if present)
    html += renderInlineQuiz(msg, msgIndex);

    html += '</div></div>';
    return html;
  }

  function renderMessages() {
    var container = document.querySelector('[data-chat-messages]');
    var empty = document.querySelector('[data-chat-empty]');
    if (!container) return;

    if (state.messages.length === 0) {
      container.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }

    if (empty) empty.hidden = true;

    var html = state.messages
      .map(function (m, i) {
        return m.role === 'user' ? renderUserMessage(m) : renderAssistantMessage(m, i);
      })
      .join('');

    container.innerHTML = html;

    var chatContainer = container.closest('.chat-container');
    if (chatContainer) {
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }
  }

  function showTyping() {
    var container = document.querySelector('[data-chat-messages]');
    if (!container) return;
    var typingHtml =
      '<div class="chat-message chat-message--assistant" data-typing>' +
      '<div class="chat-typing" aria-label="Assistant is typing">' +
      '<span class="chat-typing__dot"></span>' +
      '<span class="chat-typing__dot"></span>' +
      '<span class="chat-typing__dot"></span>' +
      '</div>' +
      '</div>';
    container.insertAdjacentHTML('beforeend', typingHtml);
    var chatContainer = container.closest('.chat-container');
    if (chatContainer) chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  function hideTyping() {
    var typing = document.querySelector('[data-typing]');
    if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
  }

  // ---------- input state ----------

  function updateInputState() {
    var sendBtn = document.querySelector('[data-send]');
    var input = document.querySelector('[data-question-input]');
    if (sendBtn) sendBtn.disabled = state.isAsking;
    if (input) input.disabled = state.isAsking;
  }

  // ---------- ask ----------

  async function askQuestion(question) {
    if (state.isAsking) return;
    var q = String(question || '').trim();
    if (q.length < 5) return;

    state.isAsking = true;
    updateInputState();

    state.messages.push({ role: 'user', content: q, timestamp: Date.now() });
    renderMessages();
    saveHistory();

    showTyping();

    try {
      var response = await api.post('/api/ai/ask', { question: q });
      hideTyping();

      state.messages.push({
        role: 'assistant',
        content: response.answer || 'No answer was returned.',
        keyPoints: response.keyPoints || [],
        relatedTopics: response.relatedTopics || [],
        userQuestion: q,
        timestamp: Date.now(),
      });

      // Increment the assistant question counter (used by achievements)
      if (window.MedPrep && window.MedPrep.achievements) {
        try {
          var count = window.MedPrep.achievements.incrementCount('assistantQuestions', 1);
          if (window.MedPrep.achievementsUI && count === 10) {
            window.MedPrep.achievementsUI.watch(
              { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
              {}
            );
          }
        } catch (_) {
          /* ignore */
        }
      }

      renderMessages();
      saveHistory();
    } catch (err) {
      hideTyping();

      var errorText = 'Could not generate an answer.';
      if (err && err.status === 503) {
        errorText =
          'The AI is currently unavailable. This can happen if the rate limit has been reached or the service is down. Please try again in a minute.';
      } else if (err && err.status === 429) {
        errorText = 'Too many requests. Please wait a minute before asking again.';
      } else if (err && err.message) {
        errorText = err.message;
      }

      state.messages.push({
        role: 'assistant',
        content: errorText,
        isError: true,
        timestamp: Date.now(),
      });

      renderMessages();
      saveHistory();
    }

    state.isAsking = false;
    updateInputState();
  }

  // ---------- toolbar actions ----------

  async function handleRegenerate(msgIndex) {
    var msg = state.messages[msgIndex];
    if (!msg || msg.role !== 'assistant') return;
    if (msg.regenerating) return;
    if (!msg.userQuestion) {
      showToast('Cannot regenerate — no original question', 'warning');
      return;
    }

    msg.regenerating = true;
    renderMessages();

    try {
      var response = await api.post('/api/ai/ask', {
        question: msg.userQuestion,
        bypassCache: true,
      });

      msg.content = response.answer || msg.content;
      msg.keyPoints = response.keyPoints || [];
      msg.relatedTopics = response.relatedTopics || [];
      msg.regenerating = false;
      msg.timestamp = Date.now();

      renderMessages();
      saveHistory();
      showToast('Answer regenerated', 'success');
    } catch (err) {
      msg.regenerating = false;
      renderMessages();
      showToast('Regenerate failed: ' + (err.message || 'unknown'), 'error');
    }
  }

  async function handleSaveFlashcard(msgIndex) {
    var msg = state.messages[msgIndex];
    if (!msg || msg.role !== 'assistant' || msg.isError) return;

    var front = (msg.userQuestion || '').trim();
    if (!front) {
      front = (msg.content || '').split('\n')[0].slice(0, 200).trim() || 'Medical question';
    }

    var backParts = [];
    if (Array.isArray(msg.keyPoints) && msg.keyPoints.length > 0) {
      backParts = msg.keyPoints.slice();
    } else {
      backParts = [(msg.content || '').slice(0, 1500).trim()];
    }
    var back = backParts.filter(Boolean).join('\n• ');
    if (backParts.length > 1) back = '• ' + back;

    if (!back) {
      showToast('Nothing to save', 'warning');
      return;
    }

    var card = {
      id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      front: front,
      back: back,
      source: 'assistant',
      createdAt: new Date().toISOString(),
    };

    try {
      if (window.MedPrep && window.MedPrep.idb && window.MedPrep.idb.saveCustomFlashcard) {
        await window.MedPrep.idb.saveCustomFlashcard(card);
        showToast('Saved to flashcards ✓', 'success');
      } else {
        showToast('Offline storage unavailable — cannot save', 'error');
      }
    } catch (err) {
      showToast('Save failed: ' + (err.message || 'unknown'), 'error');
    }
  }

  async function handleQuizMe(msgIndex) {
    var msg = state.messages[msgIndex];
    if (!msg || msg.role !== 'assistant' || msg.isError) return;
    if (msg.quiz) return; // already has a quiz

    var question = msg.userQuestion || (msg.content || '').slice(0, 200).trim();
    if (!question || question.length < 5) {
      showToast('Not enough context to generate a quiz', 'warning');
      return;
    }

    msg.quiz = { state: 'loading' };
    renderMessages();

    try {
      var response = await api.post('/api/ai/quiz-me', { question: question, count: 3 });
      var questions = (response && response.questions) || [];

      if (questions.length === 0) {
        msg.quiz = { state: 'error', error: 'No questions were generated' };
      } else {
        msg.quiz = {
          state: 'ready',
          questions: questions,
          answers: {},
          revealed: {},
        };
      }
      renderMessages();
      saveHistory();
    } catch (err) {
      msg.quiz = { state: 'error', error: err.message || 'Unknown error' };
      renderMessages();
    }
  }

  function handleQuizOption(msgIndex, qIndex, optionLabel) {
    var msg = state.messages[msgIndex];
    if (!msg || !msg.quiz || msg.quiz.state !== 'ready') return;
    if (msg.quiz.revealed[qIndex]) return;

    msg.quiz.answers[qIndex] = optionLabel;
    msg.quiz.revealed[qIndex] = true;
    renderMessages();
    saveHistory();
  }

  function handleQuizClose(msgIndex) {
    var msg = state.messages[msgIndex];
    if (!msg) return;
    delete msg.quiz;
    renderMessages();
    saveHistory();
  }

  // ---------- event delegation ----------

  function wireMessageActions() {
    var container = document.querySelector('[data-chat-messages]');
    if (!container || container.dataset.actionsWired === '1') return;
    container.dataset.actionsWired = '1';

    container.addEventListener('click', function (event) {
      // Related topic chip (existing behavior)
      var relatedChip = event.target.closest('[data-related-topic]');
      if (relatedChip) {
        var topic = relatedChip.getAttribute('data-related-topic');
        if (topic) askQuestion('Explain ' + topic);
        return;
      }

      // Toolbar actions
      var actionBtn = event.target.closest('[data-msg-action]');
      if (actionBtn) {
        var action = actionBtn.getAttribute('data-msg-action');
        var idxStr = actionBtn.getAttribute('data-msg-index');
        var idx = parseInt(idxStr, 10);
        if (!Number.isFinite(idx)) return;

        if (action === 'regenerate') {
          handleRegenerate(idx);
        } else if (action === 'save-flashcard') {
          handleSaveFlashcard(idx);
        } else if (action === 'quiz-me') {
          handleQuizMe(idx);
        }
        return;
      }

      // Quiz option button
      var optBtn = event.target.closest('[data-quiz-option]');
      if (optBtn) {
        var msgIdx = parseInt(optBtn.getAttribute('data-msg-index'), 10);
        var qIdx = parseInt(optBtn.getAttribute('data-quiz-qindex'), 10);
        var label = optBtn.getAttribute('data-quiz-option');
        if (Number.isFinite(msgIdx) && Number.isFinite(qIdx) && label) {
          handleQuizOption(msgIdx, qIdx, label);
        }
        return;
      }

      // Quiz close button
      var closeBtn = event.target.closest('[data-quiz-close]');
      if (closeBtn) {
        var closeIdx = parseInt(closeBtn.getAttribute('data-msg-index'), 10);
        if (Number.isFinite(closeIdx)) handleQuizClose(closeIdx);
        return;
      }
    });
  }

  // ---------- composer ----------

  function wireComposer() {
    var form = document.querySelector('[data-composer]');
    var input = document.querySelector('[data-question-input]');
    if (!form || !input) return;

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var q = input.value.trim();
      if (!q) return;
      input.value = '';
      askQuestion(q);
    });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    });
  }

  function wireSuggestions() {
    var container = document.querySelector('[data-suggestions]');
    if (!container) return;

    container.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-suggestion]');
      if (!btn) return;
      var text = btn.textContent.trim();
      if (text) askQuestion(text);
    });
  }

  function wireClearChat() {
    var btn = document.querySelector('[data-clear-chat]');
    if (!btn) return;
    btn.addEventListener('click', async function () {
      if (state.messages.length === 0) return;
      var ok = await window.MedPrep.toast.confirm({
        title: 'Clear the conversation?',
        message: 'This cannot be undone.',
        confirmLabel: 'Clear chat',
        cancelLabel: 'Cancel',
        danger: true,
      });
      if (!ok) return;
      clearHistory();
      window.MedPrep.toast.success('Chat cleared');
    });
  }

  // ---------- boot ----------

  function boot() {
    state.messages = loadHistory();
    renderMessages();
    wireComposer();
    wireSuggestions();
    wireMessageActions();
    wireClearChat();
    updateInputState();
    registerAssistantShortcuts();
  }

  function registerAssistantShortcuts() {
    if (!window.MedPrep || !window.MedPrep.shortcuts) return;

    window.MedPrep.shortcuts.register({
      scope: 'Assistant',
      keys: 'Shift+Enter',
      label: 'Submit question',
      description: 'Send the question in the composer (Enter alone submits too)',
      when: function () {
        return true;
      },
      handler: function () {
        // The composer already handles Shift+Enter natively — no-op for
        // documentation purposes (the modal still lists it)
      },
    });

    window.MedPrep.shortcuts.register({
      scope: 'Assistant',
      keys: 'Escape',
      label: 'Close quiz',
      description: 'Close the inline quiz if one is open',
      when: function () {
        return Boolean(document.querySelector('.inline-quiz'));
      },
      handler: function (e) {
        e.preventDefault();
        var closeBtn = document.querySelector('[data-quiz-close]');
        if (closeBtn) closeBtn.click();
      },
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();




