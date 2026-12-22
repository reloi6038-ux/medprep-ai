/**
 * public/js/assistant.js
 * ---------------------------------------------------------------------------
 * AI revision assistant chat logic.
 *
 * Flow:
 *   1. User types a question → Enter (or "Ask" button) → POST /api/ai/ask
 *   2. Response: { answer (markdown), keyPoints[], relatedTopics[] }
 *   3. Render as structured message: markdown + key points + related topic chips
 *   4. Related topic chips are clickable — clicking sends a follow-up question
 *   5. Chat history persists to localStorage (last 20 messages)
 *
 * Depends on: storage.js, api.js, markdown.js, chrome.js (loaded before).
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
      /* quota or privacy mode — ignore */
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

  // ---------- rendering ----------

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

  function renderUserMessage(msg) {
    return (
      '<div class="chat-message chat-message--user">' +
      '<div class="chat-bubble chat-bubble--user">' +
      escapeHtml(msg.content) +
      '</div>' +
      '</div>'
    );
  }

  function renderAssistantMessage(msg) {
    var bubbleClass = 'chat-bubble chat-bubble--assistant';
    if (msg.isError) bubbleClass += ' chat-bubble--error';

    var html = '<div class="chat-message chat-message--assistant">';
    html += '<div class="' + bubbleClass + '">';

    if (msg.isError) {
      html += escapeHtml(msg.content);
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
      .map(function (m) {
        return m.role === 'user' ? renderUserMessage(m) : renderAssistantMessage(m);
      })
      .join('');

    container.innerHTML = html;

    // Scroll to bottom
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
    if (chatContainer) {
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }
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

    // Add user message
    state.messages.push({ role: 'user', content: q, timestamp: Date.now() });
    renderMessages();
    saveHistory();

    // Show typing indicator
    showTyping();

    try {
      var response = await api.post('/api/ai/ask', { question: q });

      hideTyping();

      state.messages.push({
        role: 'assistant',
        content: response.answer || 'No answer was returned.',
        keyPoints: response.keyPoints || [],
        relatedTopics: response.relatedTopics || [],
        timestamp: Date.now(),
      });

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

  // ---------- wire ----------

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
      // Enter alone (no Shift) submits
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

  function wireRelatedTopics() {
    var container = document.querySelector('[data-chat-messages]');
    if (!container) return;

    container.addEventListener('click', function (event) {
      var chip = event.target.closest('[data-related-topic]');
      if (!chip) return;
      var topic = chip.getAttribute('data-related-topic');
      if (!topic) return;
      askQuestion('Explain ' + topic);
    });
  }

  function wireClearChat() {
    var btn = document.querySelector('[data-clear-chat]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (state.messages.length === 0) return;
      if (!window.confirm('Clear the conversation? This cannot be undone.')) return;
      clearHistory();
    });
  }

  // ---------- boot ----------

  function boot() {
    state.messages = loadHistory();
    renderMessages();
    wireComposer();
    wireSuggestions();
    wireRelatedTopics();
    wireClearChat();
    updateInputState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
