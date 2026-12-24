/**
 * public/js/celebrate.js
 * ---------------------------------------------------------------------------
 * Success animation helpers. Pure client-side, no dependencies.
 *
 * Exposes window.MedPrep.celebrate:
 *   confetti(options)             → burst of colored particles from a point
 *   sparkle(element)              → soft pulse around an element (CSS-based)
 *   celebrateForScore(score, { target, resultsEl })
 *     → picks the right celebration based on the percentage:
 *         >= 100 → confetti + sparkle + "Perfect!" badge
 *         >= 90  → sparkle + "Excellent!" badge
 *         >= 70  → success toast (bounce handled by toast.css)
 *         <  70  → nothing
 *
 * Respects prefers-reduced-motion: all animations are skipped and no canvas
 * is created when the user has reduced motion enabled.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function prefersReducedMotion() {
    try {
      return (
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch {
      return false;
    }
  }

  // ---------- Confetti ----------

  var CONFETTI_COLORS = [
    '#0891b2', // teal
    '#059669', // emerald
    '#22d3ee', // bright teal
    '#34d399', // bright emerald
    '#fbbf24', // amber (accent for pop)
    '#f472b6', // pink (accent for pop)
  ];

  function confetti(options) {
    if (prefersReducedMotion()) return null;

    options = options || {};
    var count = Math.max(1, Math.min(200, options.count || 80));
    var colors = Array.isArray(options.colors) ? options.colors : CONFETTI_COLORS;
    var duration = options.duration || 2600;
    var spread = options.spread === undefined ? 90 : options.spread; // degrees
    var gravity = options.gravity === undefined ? 0.45 : options.gravity;
    var origin = options.origin || {};
    var ox =
      typeof origin.x === 'number' ? origin.x : window.innerWidth / 2;
    var oy =
      typeof origin.y === 'number' ? origin.y : window.innerHeight / 2;

    // Reuse a single canvas if one is already mounted
    var canvas = document.querySelector('.confetti-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'confetti-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
    }

    var dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Spawn particles
    var particles = [];
    var spreadRad = (spread * Math.PI) / 180;
    for (var i = 0; i < count; i += 1) {
      var angle = (Math.random() - 0.5) * spreadRad - Math.PI / 2;
      var speed = 6 + Math.random() * 10;
      particles.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.4,
        size: 4 + Math.random() * 7,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
        decay: 0.008 + Math.random() * 0.008,
        shape: Math.random() < 0.3 ? 'circle' : 'rect',
      });
    }

    var raf = null;
    var startedAt = performance.now();

    function frame(now) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      var elapsed = now - startedAt;
      var alive = 0;

      for (var j = particles.length - 1; j >= 0; j -= 1) {
        var p = particles[j];
        p.vy += gravity;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;

        if (p.life <= 0 || p.y > window.innerHeight + 60) {
          particles.splice(j, 1);
          continue;
        }
        alive += 1;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life * 1.8);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
        }
        ctx.restore();
      }

      if (alive > 0 && elapsed < duration) {
        raf = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    }

    if (raf !== null) {
      window.cancelAnimationFrame(raf);
    }
    raf = window.requestAnimationFrame(frame);

    return canvas;
  }

  // ---------- Sparkle ----------

  function sparkle(element) {
    if (prefersReducedMotion() || !element) return;
    // Add the class and remove it after the animation
    element.classList.remove('celebrate-sparkle');
    // Force reflow so re-adding the class restarts the animation
    void element.offsetWidth;
    element.classList.add('celebrate-sparkle');
    window.setTimeout(function () {
      element.classList.remove('celebrate-sparkle');
    }, 1800);
  }

  // ---------- "Perfect!" / "Excellent!" badge ----------

  function showBadge(label, targetEl) {
    if (!targetEl) return;
    // Remove any existing badge first
    var existing = targetEl.querySelector('.celebrate-badge');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    var badge = document.createElement('div');
    badge.className = 'celebrate-badge';
    badge.setAttribute('role', 'status');
    badge.innerHTML =
      '<span class="celebrate-badge__inner">' +
      '<span class="celebrate-badge__text">' + label + '</span>' +
      '</span>';
    targetEl.appendChild(badge);

    // Auto-remove after a few seconds
    window.setTimeout(function () {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }, 4000);
  }

  // ---------- Main entry point ----------

  /**
   * Pick the right celebration for a given score.
   *
   * @param {number} scorePercentage — 0 to 100
   * @param {object} opts
   *   target      — DOM element to sparkle (e.g. score ring)
   *   resultsEl   — container to attach the badge to
   */
  function celebrateForScore(scorePercentage, opts) {
    opts = opts || {};
    var pct = Number(scorePercentage) || 0;
    var target = opts.target || null;
    var resultsEl = opts.resultsEl || null;

    if (pct >= 100) {
      // Perfect — full celebration
      confetti({ count: 120, spread: 110, duration: 3200 });
      if (target) sparkle(target);
      if (resultsEl) showBadge('Perfect!', resultsEl);
      return 'perfect';
    }

    if (pct >= 90) {
      // Excellent — sparkle + badge, no confetti
      if (target) sparkle(target);
      if (resultsEl) showBadge('Excellent!', resultsEl);
      return 'excellent';
    }

    if (pct >= 70) {
      // Solid pass — success toast handles the bounce
      if (window.MedPrep && window.MedPrep.toast) {
        window.MedPrep.toast.success('Well done — ' + Math.round(pct) + '%');
      }
      return 'pass';
    }

    // Below 70% — no celebration
    return 'none';
  }

  window.MedPrep.celebrate = {
    confetti: confetti,
    sparkle: sparkle,
    showBadge: showBadge,
    celebrateForScore: celebrateForScore,
  };
})();
