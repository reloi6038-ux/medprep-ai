/**
 * public/js/pwa.js
 * ---------------------------------------------------------------------------
 * Progressive Web App bootstrap:
 *   - Registers /service-worker.js
 *   - Shows an "Install app" banner when the browser fires
 *     beforeinstallprompt (Chrome / Edge / Android)
 *   - Updates the banner if the app is already installed
 *   - Provides a small toast when a new SW version is available
 *
 * The install banner is dismissible and stays dismissed for 30 days.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var STORAGE_DISMISSED_KEY = 'medprep.pwa.installDismissedUntil';
  var DISMISS_DAYS = 30;

  window.MedPrep = window.MedPrep || {};

  // ---------- dismissal state ----------

  function isDismissed() {
    try {
      var raw = window.localStorage.getItem(STORAGE_DISMISSED_KEY);
      if (!raw) return false;
      var until = parseInt(raw, 10);
      return Number.isFinite(until) && until > Date.now();
    } catch {
      return false;
    }
  }

  function dismissUntilLater() {
    try {
      var until = Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000;
      window.localStorage.setItem(STORAGE_DISMISSED_KEY, String(until));
    } catch {
      /* ignore */
    }
  }

  // ---------- service worker registration ----------

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    window.addEventListener('load', function () {
      navigator.serviceWorker
        .register('/service-worker.js', { scope: '/' })
        .then(function (registration) {
          // Detect updates
          registration.addEventListener('updatefound', function () {
            var newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', function () {
              if (
                newWorker.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                showUpdateToast();
              }
            });
          });
        })
        .catch(function (err) {
          // Service worker registration fails on non-HTTPS origins
          // (except localhost). Log but do not break the page.
          console.warn('[pwa] SW registration failed:', err.message);
        });
    });
  }

  // ---------- update toast ----------

  function showUpdateToast() {
    if (document.querySelector('.pwa-update-toast')) return;
    var toast = document.createElement('div');
    toast.className = 'pwa-update-toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML =
      '<span>New version available.</span>' +
      '<button type="button" class="pwa-update-toast__btn">Reload</button>';
    document.body.appendChild(toast);

    toast.querySelector('button').addEventListener('click', function () {
      window.location.reload();
    });

    window.setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 10000);
  }

  // ---------- install banner ----------

  var deferredPrompt = null;

  function wireInstallPrompt() {
    window.addEventListener('beforeinstallprompt', function (event) {
      // Prevent the browser's default mini-infobar
      event.preventDefault();
      deferredPrompt = event;

      if (isDismissed()) return;
      showInstallBanner();
    });

    window.addEventListener('appinstalled', function () {
      dismissUntilLater();
      removeInstallBanner();
    });
  }

  function showInstallBanner() {
    if (document.querySelector('.pwa-install-banner')) return;

    var banner = document.createElement('div');
    banner.className = 'pwa-install-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Install MedPrep AI');
    banner.innerHTML =
      '<div class="pwa-install-banner__icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 3v12"/>' +
      '<path d="M7 10l5 5 5-5"/>' +
      '<path d="M5 21h14"/>' +
      '</svg>' +
      '</div>' +
      '<div class="pwa-install-banner__text">' +
      '<strong>Install MedPrep AI</strong>' +
      '<span>Add to your home screen for quick access and offline support.</span>' +
      '</div>' +
      '<div class="pwa-install-banner__actions">' +
      '<button type="button" class="btn btn-primary btn-sm" data-install-accept>Install</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-install-dismiss>Not now</button>' +
      '</div>';

    document.body.appendChild(banner);

    banner.querySelector('[data-install-accept]').addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (choice) {
        if (choice.outcome === 'accepted') {
          dismissUntilLater();
        }
        deferredPrompt = null;
        removeInstallBanner();
      });
    });

    banner.querySelector('[data-install-dismiss]').addEventListener('click', function () {
      dismissUntilLater();
      removeInstallBanner();
    });
  }

  function removeInstallBanner() {
    var banner = document.querySelector('.pwa-install-banner');
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
  }

  // ---------- expose a small API for the page ----------

  window.MedPrep.pwa = {
    isDismissed: isDismissed,
    dismissUntilLater: dismissUntilLater,
    canInstall: function () {
      return Boolean(deferredPrompt);
    },
  };

  // ---------- boot ----------

  registerServiceWorker();
  wireInstallPrompt();
})();
