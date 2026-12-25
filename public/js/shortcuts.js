/**
 * public/js/shortcuts.js
 * ---------------------------------------------------------------------------
 * Global keyboard shortcut registry + help modal.
 *
 * Usage (from any page):
 *   MedPrep.shortcuts.register({
 *     scope: 'Quiz',
 *     keys: 'Space',            // 'Space', 'ArrowLeft', 'f', '?', ...
 *     label: 'Flip the card',
 *     description: 'Reveal the answer',   // optional
 *     when: () => !isTyping(),            // optional guard
 *     handler: (event) => { ... }
 *   });
 *
 *   MedPrep.shortcuts.showHelp();   // open the modal programmatically
 *   MedPrep.shortcuts.hideHelp();   // close it
 *
 * Pressing '?' anywhere (when not typing in a field) opens the help modal.
 * Pressing Escape closes it.
 *
 * The modal respects prefers-reduced-motion and is screen-reader friendly
 * (role="dialog", aria-modal, focus trap, Escape to close).
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  var registry = [];
  var modalEl = null;
  var previousActiveEl = null;

  // ---------- Helpers ----------

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function normalizeKey(event) {
    // Prefer `key` for letters and named keys; fall back to `code` for layout-specific
    if (event.key === ' ') return 'Space';
    if (event.key === '?') return '?';
    if (event.key === 'Escape') return 'Escape';
    if (event.key && event.key.length === 1) return event.key.toLowerCase();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      return event.key;
    }
    if (event.key === 'Enter') return 'Enter';
    if (event.key === 'Tab') return 'Tab';
    return event.code || event.key || '';
  }

  function prettyKey(key) {
    var map = {
      ArrowLeft: '←',
      ArrowRight: '→',
      ArrowUp: '↑',
      ArrowDown: '↓',
      Space: 'Space',
      Escape: 'Esc',
      Enter: 'Enter',
      Tab: 'Tab',
      '?': '?',
      'Shift+D': 'Shift + D',
      'Alt+H': 'Alt + H',
      'Shift+d': 'Shift + D',
      'Alt+h': 'Alt + H',
    };
    return map[key] || (key.length === 1 ? key.toUpperCase() : key);
  }

  // ---------- Registry ----------

  function register(entry) {
    if (!entry || typeof entry !== 'object') return;
    if (!entry.keys) return;
    if (typeof entry.handler !== 'function') return;

    // Ensure keys is an array for uniform handling
    var keys = Array.isArray(entry.keys) ? entry.keys : [entry.keys];

    keys.forEach(function (k) {
      registry.push({
        scope: entry.scope || 'General',
        key: String(k),
        label: entry.label || '',
        description: entry.description || '',
        when: typeof entry.when === 'function' ? entry.when : null,
        handler: entry.handler,
      });
    });
  }

  function clearScope(scope) {
    registry = registry.filter(function (item) {
      return item.scope !== scope;
    });
  }

  // ---------- Global keydown dispatcher ----------

  function onGlobalKeydown(event) {
    // Never hijack typing in form fields
    if (isTypingTarget(document.activeElement)) {
      // Exception: Escape always closes the help modal
      if (event.key === 'Escape' && modalEl) {
        event.preventDefault();
        hideHelp();
      }
      return;
    }

    var key = normalizeKey(event);

    // '?' always opens the help modal
    if (key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Don't open if already open
      if (!modalEl) {
        event.preventDefault();
        showHelp();
        return;
      }
    }

    // If the help modal is open, let Escape close it (handled in wireModal)
    if (modalEl) return;

    // Skip modifier combos (let browser handle Ctrl+C etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    // Find a matching registered shortcut
    for (var i = 0; i < registry.length; i++) {
      var s = registry[i];
      if (s.key !== key) continue;
      if (s.when && !s.when(event)) continue;
      try {
        s.handler(event);
      } catch (err) {
        console.warn('[shortcuts] Handler threw:', err.message);
      }
      return;
    }
  }

  // ---------- Help modal ----------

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

  function groupRegistry() {
    var groups = {};
    registry.forEach(function (item) {
      if (!item.label) return; // skip unlabeled (internal) shortcuts
      if (!groups[item.scope]) groups[item.scope] = [];
      // Dedupe by key+label within a scope (in case of double registration)
      var exists = groups[item.scope].some(function (g) {
        return g.key === item.key && g.label === item.label;
      });
      if (!exists) groups[item.scope].push(item);
    });
    return groups;
  }

  function renderHelpBody() {
    var groups = groupRegistry();
    var scopes = Object.keys(groups).sort();
    if (scopes.length === 0) {
      return (
        '<div class="shortcuts-empty">' +
        '<p>No shortcuts are registered on this page yet.</p>' +
        '</div>'
      );
    }

    var html = '';
    scopes.forEach(function (scope) {
      html += '<section class="shortcuts-group">';
      html +=
        '<h3 class="shortcuts-group__title">' + escapeHtml(scope) + '</h3>';
      html += '<ul class="shortcuts-list">';
      groups[scope].forEach(function (item) {
        html += '<li class="shortcuts-item">';
        html +=
          '<kbd class="shortcut-key">' +
          escapeHtml(prettyKey(item.key)) +
          '</kbd>';
        html += '<div class="shortcuts-item__body">';
        html +=
          '<span class="shortcuts-item__label">' +
          escapeHtml(item.label) +
          '</span>';
        if (item.description) {
          html +=
            '<span class="shortcuts-item__desc">' +
            escapeHtml(item.description) +
            '</span>';
        }
        html += '</div>';
        html += '</li>';
      });
      html += '</ul>';
      html += '</section>';
    });

    return html;
  }

  function showHelp() {
    if (modalEl) return; // already open

    previousActiveEl = document.activeElement;

    modalEl = document.createElement('div');
    modalEl.className = 'shortcuts-backdrop';
    modalEl.id = 'medprep-shortcuts-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-labelledby', 'shortcuts-title');

    modalEl.innerHTML =
      '<div class="shortcuts-modal">' +
      '<header class="shortcuts-modal__header">' +
      '<h2 class="shortcuts-modal__title" id="shortcuts-title">Keyboard shortcuts</h2>' +
      '<button type="button" class="shortcuts-modal__close" aria-label="Close shortcuts">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">' +
      '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</svg>' +
      '</button>' +
      '</header>' +
      '<div class="shortcuts-modal__body">' +
      renderHelpBody() +
      '</div>' +
      '<footer class="shortcuts-modal__footer">' +
      '<p class="shortcuts-hint">Press <kbd>?</kbd> to open this anytime · <kbd>Esc</kbd> to close</p>' +
      '</footer>' +
      '</div>';

    document.body.appendChild(modalEl);

    // Wire close + escape + focus trap
    var closeBtn = modalEl.querySelector('.shortcuts-modal__close');
    if (closeBtn) closeBtn.addEventListener('click', hideHelp);

    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) hideHelp();
    });

    document.addEventListener('keydown', trapFocus, true);

    window.requestAnimationFrame(function () {
      modalEl.classList.add('shortcuts-backdrop--visible');
      if (closeBtn) closeBtn.focus();
    });
  }

  function hideHelp() {
    if (!modalEl) return;
    var el = modalEl;
    modalEl = null;
    el.classList.remove('shortcuts-backdrop--visible');
    document.removeEventListener('keydown', trapFocus, true);

    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 180);

    if (previousActiveEl && typeof previousActiveEl.focus === 'function') {
      try {
        previousActiveEl.focus();
      } catch (_) {
        /* ignore */
      }
    }
  }

  function trapFocus(event) {
    if (!modalEl) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      hideHelp();
      return;
    }

    if (event.key !== 'Tab') return;

    var focusable = modalEl.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;

    var first = focusable[0];
    var last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // ---------- Boot ----------

  function boot() {
    document.addEventListener('keydown', onGlobalKeydown);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.MedPrep.shortcuts = {
    register: register,
    clearScope: clearScope,
    showHelp: showHelp,
    hideHelp: hideHelp,
    prettyKey: prettyKey,
  };
})();

