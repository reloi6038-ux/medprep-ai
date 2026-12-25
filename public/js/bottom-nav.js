/**
 * public/js/bottom-nav.js
 * ---------------------------------------------------------------------------
 * Mobile bottom navigation bar. Renders a 4-tab bar fixed to the bottom of
 * the viewport on screens < 768px. Hidden on tablets and desktop.
 *
 * Tabs:
 *   Home      → /
 *   Subjects  → /subjects
 *   Practise  → /quiz
 *   History   → /history
 *
 * Active state is determined by the current URL pathname so navigation feels
 * native and never needs to be re-wired on route changes.
 *
 * Depends on: nothing (self-contained). The header hamburger remains the
 * secondary nav on mobile — this bar covers the 4 most-used destinations.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  var TABS = [
    {
      id: 'home',
      label: 'Home',
      href: '/',
      match: function (p) {
        return p === '/' || p === '';
      },
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3 10.5L12 3l9 7.5"/>' +
        '<path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>' +
        '</svg>',
    },
    {
      id: 'subjects',
      label: 'Subjects',
      href: '/subjects',
      match: function (p) {
        return p === '/subjects' || p.indexOf('/subjects/') === 0;
      },
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M4 5h16v14H4z"/>' +
        '<path d="M4 9h16M9 5v14"/>' +
        '</svg>',
    },
    {
      id: 'practise',
      label: 'Practise',
      href: '/quiz',
      match: function (p) {
        return (
          p === '/quiz' ||
          p === '/play' ||
          p === '/calculators' ||
          p === '/labs' ||
          p === '/flashcards' ||
          p === '/notes' ||
          p.indexOf('/notes/') === 0 ||
          p === '/assistant' ||
          p === '/dashboard'
        );
      },
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 20h9"/>' +
        '<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"/>' +
        '</svg>',
    },
    {
      id: 'history',
      label: 'History',
      href: '/history',
      match: function (p) {
        return (
          p === '/history' ||
          p === '/results' ||
          p === '/mistakes'
        );
      },
      icon:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3 12a9 9 0 1 0 3-6.7"/>' +
        '<path d="M3 4v5h5"/>' +
        '<path d="M12 7v5l3 2"/>' +
        '</svg>',
    },
  ];

  function currentPath() {
    var p = window.location.pathname;
    // Normalise trailing slash
    if (p.length > 1 && p.charAt(p.length - 1) === '/') {
      p = p.slice(0, -1);
    }
    return p;
  }

  function activeTabId() {
    var p = currentPath();
    for (var i = 0; i < TABS.length; i++) {
      if (TABS[i].match(p)) return TABS[i].id;
    }
    return null;
  }

  function render() {
    // Remove any existing bar (in case of re-boot)
    var existing = document.getElementById('medprep-bottom-nav');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    var active = activeTabId();

    var bar = document.createElement('nav');
    bar.id = 'medprep-bottom-nav';
    bar.className = 'bottom-nav';
    bar.setAttribute('aria-label', 'Primary mobile navigation');

    var html = '<ul class="bottom-nav__list" role="list">';
    TABS.forEach(function (tab) {
      var isActive = tab.id === active;
      html +=
        '<li class="bottom-nav__item">' +
        '<a class="bottom-nav__link' +
        (isActive ? ' bottom-nav__link--active' : '') +
        '" href="' +
        tab.href +
        '"' +
        (isActive ? ' aria-current="page"' : '') +
        '>' +
        '<span class="bottom-nav__icon">' +
        tab.icon +
        '</span>' +
        '<span class="bottom-nav__label">' +
        tab.label +
        '</span>' +
        '</a>' +
        '</li>';
    });
    html += '</ul>';

    bar.innerHTML = html;
    document.body.appendChild(bar);

    // Add a class on <body> so base.css can add bottom padding on mobile
    document.body.classList.add('has-bottom-nav');
  }

  function boot() {
    render();

    // Re-run on hashchange? Not needed — nav is by pathname.
    // Handle visibility for accessibility (e.g. if a modal is open).
    // (Left as a hook for future modal integration.)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.MedPrep.bottomNav = {
    render: render,
    activeTabId: activeTabId,
    TABS: TABS,
  };
})();
