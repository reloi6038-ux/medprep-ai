/**
 * public/js/share.js
 * ---------------------------------------------------------------------------
 * Share + copy-to-clipboard helper. Used by results page to share the results
 * URL, and by any page that needs clipboard feedback.
 *
 * Exposes window.MedPrep.share:
 *   copy(text)        → Promise<boolean>  (copies to clipboard)
 *   shareOrCopy(opts) → Promise<boolean>  (native share on mobile, copy on desktop)
 *   shareUrl(url, title?) → Promise<boolean>
 *
 * Feedback:
 *   - Success → MedPrep.toast.success('Link copied')
 *   - Failure → MedPrep.toast.error('Could not copy')
 *
 * Depends on: toast.js (gracefully no-ops if unavailable)
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function toast(type, message) {
    if (window.MedPrep && window.MedPrep.toast) {
      window.MedPrep.toast[type](message);
    } else {
      console.log('[share]', type, message);
    }
  }

  /**
   * Copy text to clipboard. Tries the modern Clipboard API first, falls back
   * to a hidden textarea + execCommand (still works in older browsers and
   * when the Clipboard API is blocked by permissions).
   */
  async function copy(text) {
    if (!text) return false;
    text = String(text);

    // Modern API — requires user gesture + secure context (HTTPS or localhost)
    if (navigator.clipboard && window.isSecureContext !== false) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fall through to legacy path
        console.warn('[share] clipboard API failed:', err.message);
      }
    }

    // Legacy fallback — hidden textarea + execCommand
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      console.warn('[share] execCommand copy failed:', err.message);
      return false;
    }
  }

  /**
   * Share via native share sheet (mobile) or copy to clipboard (desktop).
   *
   * @param {object} opts
   * @param {string} opts.title
   * @param {string} opts.text
   * @param {string} opts.url
   * @returns {Promise<boolean>}
   */
  async function shareOrCopy(opts) {
    opts = opts || {};

    // Native share — works on mobile + some desktop browsers
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: opts.title || 'MedPrep AI',
          text: opts.text || '',
          url: opts.url || window.location.href,
        });
        return true;
      } catch (err) {
        // User cancelled the share sheet — not an error
        if (err && err.name === 'AbortError') return false;
        // Other error — fall through to copy
        console.warn('[share] navigator.share failed:', err && err.message);
      }
    }

    // Fall back to copy
    var ok = await copy(opts.url || window.location.href);
    if (ok) {
      toast('success', 'Link copied to clipboard');
    } else {
      toast('error', 'Could not copy link');
    }
    return ok;
  }

  async function shareUrl(url, title) {
    return shareOrCopy({
      title: title || 'MedPrep AI result',
      url: url || window.location.href,
    });
  }

  window.MedPrep.share = {
    copy: copy,
    shareOrCopy: shareOrCopy,
    shareUrl: shareUrl,
  };
})();
