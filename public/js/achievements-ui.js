/**
 * public/js/achievements-ui.js
 * ---------------------------------------------------------------------------
 * Renders the achievements grid on the dashboard (and the /achievements page)
 * and watches for newly-unlocked badges to fire a celebration toast.
 *
 * Depends on: achievements.js, celebrate.js (optional — falls back to toast)
 *
 * Public API:
 *   render(containerSelector, dashboard, metaOverrides)
 *       → renders badge cards into the given container
 *   watch(dashboard, metaOverrides)
 *       → evaluates badges, fires toast for any newly earned, returns result
 *   toastNewlyEarned(newlyEarned)
 *       → convenience for pages that want to fire the toast without a grid
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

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

  function renderBadgeCard(badge, isUnlocked, progress) {
    var cls = 'badge-card';
    if (isUnlocked) cls += ' badge-card--unlocked';
    else cls += ' badge-card--locked';
    cls += ' badge-card--' + (badge.tier || 'bronze');

    var progressHtml = '';
    if (!isUnlocked && progress) {
      var pct = Math.round(progress.pct * 100);
      progressHtml =
        '<div class="badge-card__progress" aria-hidden="true">' +
        '<div class="badge-card__progress-bar" style="width:' + pct + '%"></div>' +
        '</div>' +
        '<p class="badge-card__progress-text">' +
        escapeHtml(progress.current) + ' / ' + escapeHtml(progress.target) +
        '</p>';
    }

    var ariaLabel =
      (badge.emoji || '') + ' ' + badge.title + ' — ' +
      (isUnlocked ? 'unlocked' : 'locked. ' + badge.description);

    return (
      '<article class="' + cls + '" aria-label="' + escapeHtml(ariaLabel) + '">' +
      '<div class="badge-card__icon" aria-hidden="true">' +
      (isUnlocked ? badge.emoji : '🔒') +
      '</div>' +
      '<h3 class="badge-card__title">' + escapeHtml(badge.title) + '</h3>' +
      '<p class="badge-card__desc">' + escapeHtml(badge.description) + '</p>' +
      progressHtml +
      '</article>'
    );
  }

  function render(containerSelector, dashboard, metaOverrides) {
    var container = document.querySelector(containerSelector);
    if (!container) return;

    var ach = window.MedPrep.achievements;
    if (!ach) return;

    var result = ach.evaluate(dashboard || {}, metaOverrides);
    var earnedSet = new Set(result.earned);
    var badges = ach.list();

    // Sort: unlocked first, then by tier (gold > silver > bronze)
    var tierOrder = { gold: 0, silver: 1, bronze: 2 };

    badges.sort(function (a, b) {
      var aUnlocked = earnedSet.has(a.id) ? 0 : 1;
      var bUnlocked = earnedSet.has(b.id) ? 0 : 1;
      if (aUnlocked !== bUnlocked) return aUnlocked - bUnlocked;
      return (tierOrder[a.tier] || 3) - (tierOrder[b.tier] || 3);
    });

    var html = badges
      .map(function (b) {
        var isUnlocked = earnedSet.has(b.id);
        var progress = isUnlocked ? null : ach.progressFor(b.id, dashboard, metaOverrides);
        return renderBadgeCard(b, isUnlocked, progress);
      })
      .join('');

    container.innerHTML = html;

    // Update summary counts
    var summaryEl = document.querySelector('[data-achievements-summary]');
    if (summaryEl) {
      summaryEl.textContent =
        result.earned.length + ' / ' + badges.length + ' unlocked';
    }

    return result;
  }

  function toastNewlyEarned(newlyEarned) {
    if (!newlyEarned || newlyEarned.length === 0) return;
    var ach = window.MedPrep.achievements;
    if (!ach) return;

    // If multiple badges earned at once, show a combined toast; otherwise
    // show one per badge with a small delay.
    var names = newlyEarned
      .map(function (id) {
        var b = ach.get(id);
        return b ? b.emoji + ' ' + b.title : id;
      })
      .filter(Boolean);

    if (names.length === 0) return;

    var title = names.length === 1 ? 'Badge unlocked!' : 'Badges unlocked!';
    var message = names.join(' · ');

    if (window.MedPrep.celebrate && names.length > 0) {
      // Small confetti for badge unlocks (reduced count so it's not over the top)
      try {
        window.MedPrep.celebrate.confetti({ count: 40, duration: 1800 });
      } catch (_) {
        /* ignore */
      }
    }

    if (window.MedPrep.toast) {
      window.MedPrep.toast.success(message, {
        title: title,
        duration: 6000,
      });
    }
  }

  function watch(dashboard, metaOverrides) {
    var ach = window.MedPrep.achievements;
    if (!ach) return null;
    var result = ach.evaluate(dashboard || {}, metaOverrides);
    if (result.newlyEarned.length > 0) {
      toastNewlyEarned(result.newlyEarned);
    }
    return result;
  }

  window.MedPrep.achievementsUI = {
    render: render,
    watch: watch,
    toastNewlyEarned: toastNewlyEarned,
  };
})();
