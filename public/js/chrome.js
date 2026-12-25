/**
 * public/js/chrome.js
 * ---------------------------------------------------------------------------
 * Shared chrome for non-landing pages: theme toggle, mobile menu, footer year.
 *
 * Depends on window.MedPrep.storage. Load after storage.js, before the
 * page-specific script (subjects.js, subject.js).
 *
 * Exposes `window.MedPrep.chrome` for page scripts to call if needed.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  var MedPrep = (window.MedPrep = window.MedPrep || {});
  var storage = MedPrep.storage;

  function currentEffectiveTheme() {
    if (document.documentElement.getAttribute('data-theme') === 'dark') return 'dark';
    return 'light';
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  function wireThemeToggle() {
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = currentEffectiveTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      if (storage && storage.setTheme) storage.setTheme(next);
    });
  }

  function wireMobileMenu() {
    var btn = document.querySelector('[data-menu-toggle]');
    var nav = document.getElementById('primary-nav');
    if (!btn || !nav) return;

    function setOpen(open) {
      nav.classList.toggle('site-nav--open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }

    btn.addEventListener('click', function () {
      var isOpen = nav.classList.contains('site-nav--open');
      setOpen(!isOpen);
    });

    nav.addEventListener('click', function (event) {
      if (event.target && event.target.closest('a')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('site-nav--open')) {
        setOpen(false);
        btn.focus();
      }
    });
  }

  function setFooterYear() {
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  function injectNavLinks() {
    var navList = document.querySelector('.site-nav__list');
    if (!navList) return;

    // Dashboard link — first injected nav item
    if (!navList.querySelector('a[href="/achievements"]')) {
      var liAch = document.createElement('li');
      var aAch = document.createElement('a');
      aAch.href = '/achievements';
      aAch.textContent = 'Achievements';
      liAch.appendChild(aAch);
      navList.appendChild(liAch);
    }
    if (!navList.querySelector('a[href="/dashboard"]')) {
      var liD = document.createElement('li');
      var aD = document.createElement('a');
      aD.href = '/dashboard';
      aD.textContent = 'Dashboard';
      liD.appendChild(aD);
      navList.appendChild(liD);
    }

    if (!navList.querySelector('a[href="/calculators"]')) {
      var liCalc = document.createElement('li');
      var aCalc = document.createElement('a');
      aCalc.href = '/calculators';
      aCalc.textContent = 'Calculators';
      liCalc.appendChild(aCalc);
      navList.appendChild(liCalc);
    }
    if (!navList.querySelector('a[href="/labs"]')) {
      var liLabs = document.createElement('li');
      var aLabs = document.createElement('a');
      aLabs.href = '/labs';
      aLabs.textContent = 'Labs';
      liLabs.appendChild(aLabs);
      navList.appendChild(liLabs);
    }
    if (!navList.querySelector('a[href="/history"]')) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '/history';
      a.textContent = 'History';
      li.appendChild(a);
      navList.appendChild(li);
    }

    if (!navList.querySelector('a[href="/mistakes"]')) {
      var li2 = document.createElement('li');
      var a2 = document.createElement('a');
      a2.href = '/mistakes';
      a2.textContent = 'Mistakes';
      li2.appendChild(a2);
      navList.appendChild(li2);
    }

    if (!navList.querySelector('a[href="/assistant"]')) {
      var li3 = document.createElement('li');
      var a3 = document.createElement('a');
      a3.href = '/assistant';
      a3.textContent = 'Ask AI';
      li3.appendChild(a3);
      navList.appendChild(li3);
    }

    if (!navList.querySelector('a[href="/flashcards"]')) {
      var liF = document.createElement('li');
      var aF = document.createElement('a');
      aF.href = '/flashcards';
      aF.textContent = 'Flashcards';
      liF.appendChild(aF);
      navList.appendChild(liF);
    }

    if (!navList.querySelector('a[href="/notes"]')) {
      var liN = document.createElement('li');
      var aN = document.createElement('a');
      aN.href = '/notes';
      aN.textContent = 'Notes';
      liN.appendChild(aN);
      navList.appendChild(liN);
    }

    // Show Admin link only when the user has an active admin session
    try {
      if (
        window.sessionStorage.getItem('medprep.adminKey') &&
        !navList.querySelector('a[href="/admin"]')
      ) {
        var li4 = document.createElement('li');
        var a4 = document.createElement('a');
        a4.href = '/admin';
        a4.textContent = 'Admin';
        li4.appendChild(a4);
        navList.appendChild(li4);
      }
    } catch {
      /* sessionStorage blocked — skip */
    }
  }

  function boot() {
    wireThemeToggle();
    wireMobileMenu();
    setFooterYear();
    injectNavLinks();

    // Register global keyboard shortcuts with the shortcuts module
    // (shortcuts.js loads after chrome.js, so we defer registration slightly)
    if (window.MedPrep && window.MedPrep.shortcuts) {
      registerGlobalShortcuts();
    } else {
      // Wait for shortcuts.js to load
      document.addEventListener('DOMContentLoaded', function () {
        if (window.MedPrep && window.MedPrep.shortcuts) {
          registerGlobalShortcuts();
        }
      });
    }
  }

  function registerGlobalShortcuts() {
    if (!window.MedPrep || !window.MedPrep.shortcuts) return;

    // Theme toggle: Shift+D
    window.MedPrep.shortcuts.register({
      scope: 'General',
      keys: ['Shift+D', 'shift+d'],
      label: 'Toggle dark mode',
      description: 'Switch between light and dark theme',
      when: function (e) {
        return e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
      },
      handler: function (e) {
        e.preventDefault();
        var btn = document.querySelector('[data-theme-toggle]');
        if (btn) btn.click();
      },
    });

    // Open help modal: '?'
    window.MedPrep.shortcuts.register({
      scope: 'General',
      keys: '?',
      label: 'Open this shortcut help',
      description: 'Show the keyboard shortcuts modal',
      handler: function (e) {
        e.preventDefault();
        // Global dispatcher already opens the modal — no-op guard
      },
    });

    // Home: Alt+H
    window.MedPrep.shortcuts.register({
      scope: 'General',
      keys: 'Alt+H',
      label: 'Go to home page',
      description: 'Navigate to the landing page',
      when: function (e) {
        return e.altKey && !e.ctrlKey && !e.metaKey;
      },
      handler: function (e) {
        e.preventDefault();
        window.location.href = '/';
      },
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  MedPrep.chrome = {
    wireThemeToggle: wireThemeToggle,
    wireMobileMenu: wireMobileMenu,
    setFooterYear: setFooterYear,
  };
})();




