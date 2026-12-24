/**
 * public/js/toast.js
 * ---------------------------------------------------------------------------
 * Global toast + confirm dialog system. Replaces alert() and confirm() across
 * the whole app with a unified, accessible, dark-mode-aware UX.
 *
 * Exposes window.MedPrep.toast:
 *   show({ type, title, message, duration, action }) → element
 *   success(message, opts?) / error / warning / info   — shortcuts
 *   confirm({ title, message, confirmLabel, cancelLabel, danger }) → Promise<boolean>
 *   dismissAll()
 *
 * - Toasts stack at the top-center of the viewport, max 3 visible.
 * - Confirm dialog is modal (backdrop + focus trap + Escape/Enter).
 * - Roles/aria-live set per toast type; screen-reader friendly.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  var MAX_TOASTS = 3;
  var DEFAULT_DURATION = 4000;

  var stackEl = null;
  var activeToasts = [];

  function ensureStack() {
    if (stackEl && stackEl.parentNode) return stackEl;
    stackEl = document.createElement('div');
    stackEl.className = 'toast-stack';
    stackEl.setAttribute('aria-live', 'polite');
    stackEl.setAttribute('aria-atomic', 'true');
    document.body.appendChild(stackEl);
    return stackEl;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function iconFor(type) {
    var base = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    if (type === 'success') return base + '<path d="M20 6L9 17l-5-5"/></svg>';
    if (type === 'error') return base + '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>';
    if (type === 'warning') return base + '<path d="M10.3 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>';
    return base + '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>';
  }

  function dismiss(el) {
    if (!el || !el.parentNode) return;
    el.classList.remove('toast--visible');
    el.classList.add('toast--hiding');
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      var idx = activeToasts.indexOf(el);
      if (idx !== -1) activeToasts.splice(idx, 1);
    }, 260);
  }

  function show(options) {
    if (typeof options === 'string') options = { message: options };
    options = options || {};

    var type = options.type || 'info';
    var title = options.title || '';
    var message = options.message || '';
    var duration = options.duration === undefined ? DEFAULT_DURATION : options.duration;
    var action = options.action || null;

    ensureStack();

    while (activeToasts.length >= MAX_TOASTS) {
      dismiss(activeToasts[0]);
    }

    var el = document.createElement('div');
    el.className = 'toast toast--' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');

    var html = '<span class="toast__icon" aria-hidden="true">' + iconFor(type) + '</span>';
    html += '<div class="toast__content">';
    if (title) html += '<p class="toast__title">' + escapeHtml(title) + '</p>';
    if (message) {
      html += '<p class="toast__message">' + escapeHtml(message).replace(/\n/g, '<br>') + '</p>';
    }
    html += '</div>';
    if (action && action.label) {
      html += '<button type="button" class="toast__action">' + escapeHtml(action.label) + '</button>';
    }
    html +=
      '<button type="button" class="toast__close" aria-label="Dismiss notification">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">' +
      '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</svg>' +
      '</button>';

    el.innerHTML = html;

    if (action && action.label) {
      el.querySelector('.toast__action').addEventListener('click', function () {
        try {
          if (typeof action.onClick === 'function') action.onClick();
        } catch (e) {
          /* ignore */
        }
        dismiss(el);
      });
    }

    el.querySelector('.toast__close').addEventListener('click', function () {
      dismiss(el);
    });

    stackEl.appendChild(el);
    activeToasts.push(el);

    window.requestAnimationFrame(function () {
      el.classList.add('toast--visible');
    });

    if (duration > 0) {
      window.setTimeout(function () {
        dismiss(el);
      }, duration);
    }

    return el;
  }

  function confirmDialog(options) {
    return new Promise(function (resolve) {
      if (typeof options === 'string') options = { message: options };
      options = options || {};

      var title = options.title || 'Are you sure?';
      var message = options.message || '';
      var confirmLabel = options.confirmLabel || 'Confirm';
      var cancelLabel = options.cancelLabel || 'Cancel';
      var danger = Boolean(options.danger);

      var backdrop = document.createElement('div');
      backdrop.className = 'confirm-backdrop';

      var modal = document.createElement('div');
      modal.className = 'confirm-modal';
      modal.setAttribute('role', 'alertdialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'medprep-confirm-title');
      modal.setAttribute('aria-describedby', 'medprep-confirm-message');

      modal.innerHTML =
        '<h2 class="confirm-modal__title" id="medprep-confirm-title">' + escapeHtml(title) + '</h2>' +
        '<p class="confirm-modal__message" id="medprep-confirm-message">' + escapeHtml(message).replace(/\n/g, '<br>') + '</p>' +
        '<div class="confirm-modal__actions">' +
        '<button type="button" class="btn btn-secondary" data-confirm-cancel>' + escapeHtml(cancelLabel) + '</button>' +
        '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-confirm-ok>' + escapeHtml(confirmLabel) + '</button>' +
        '</div>';

      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);

      var previousActive = document.activeElement;
      var cancelBtn = modal.querySelector('[data-confirm-cancel]');
      var okBtn = modal.querySelector('[data-confirm-ok]');

      function close(result) {
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        document.removeEventListener('keydown', onKeydown, true);
        if (previousActive && typeof previousActive.focus === 'function') {
          try {
            previousActive.focus();
          } catch (e) {
            /* ignore */
          }
        }
        resolve(result);
      }

      function onKeydown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close(false);
        } else if (e.key === 'Enter' && document.activeElement === okBtn) {
          e.preventDefault();
          e.stopPropagation();
          close(true);
        } else if (e.key === 'Tab') {
          var focusable = [cancelBtn, okBtn];
          var idx = focusable.indexOf(document.activeElement);
          if (idx === -1) {
            e.preventDefault();
            cancelBtn.focus();
          } else if (e.shiftKey && idx === 0) {
            e.preventDefault();
            okBtn.focus();
          } else if (!e.shiftKey && idx === focusable.length - 1) {
            e.preventDefault();
            cancelBtn.focus();
          }
        }
      }

      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) close(false);
      });

      cancelBtn.addEventListener('click', function () {
        close(false);
      });
      okBtn.addEventListener('click', function () {
        close(true);
      });

      document.addEventListener('keydown', onKeydown, true);

      window.requestAnimationFrame(function () {
        backdrop.classList.add('confirm-backdrop--visible');
        cancelBtn.focus();
      });
    });
  }

  function wrapperFor(type) {
    return function (message, opts) {
      var options = Object.assign({}, opts || {}, { type: type, message: message });
      return show(options);
    };
  }

  window.MedPrep.toast = {
    show: show,
    success: wrapperFor('success'),
    error: wrapperFor('error'),
    warning: wrapperFor('warning'),
    info: wrapperFor('info'),
    confirm: confirmDialog,
    dismissAll: function () {
      activeToasts.slice().forEach(dismiss);
    },
  };
})();
