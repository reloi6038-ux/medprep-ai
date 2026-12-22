/**
 * public/js/markdown.js
 * ---------------------------------------------------------------------------
 * Minimal markdown → HTML renderer. Handles:
 *   - # H1, ## H2, ### H3
 *   - **bold**, *italic*, `code`
 *   - Unordered (- or *) and ordered (1.) lists
 *   - Paragraphs separated by blank lines
 *
 * Security: input is HTML-escaped BEFORE any markdown processing, so
 * user/AI text cannot inject <script> or other unsafe HTML.
 *
 * Exposes window.MedPrep.markdown.render(text).
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function applyInline(text) {
    // Bold first (must run before italic to avoid consuming ** as *)
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Italic — only if not part of a bold (bold already consumed)
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    // Inline code
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
    return text;
  }

  function render(text) {
    if (!text) return '';

    var escaped = escapeHtml(text);
    var lines = escaped.split('\n');
    var output = [];
    var inList = false;
    var listType = null;

    function closeList() {
      if (inList) {
        output.push('</' + listType + '>');
        inList = false;
        listType = null;
      }
    }

    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];

      // Headings
      if (/^### /.test(line)) {
        closeList();
        output.push('<h3>' + applyInline(line.slice(4)) + '</h3>');
        continue;
      }
      if (/^## /.test(line)) {
        closeList();
        output.push('<h2>' + applyInline(line.slice(3)) + '</h2>');
        continue;
      }
      if (/^# /.test(line)) {
        closeList();
        output.push('<h1>' + applyInline(line.slice(2)) + '</h1>');
        continue;
      }

      // Unordered list
      if (/^[-*] /.test(line)) {
        if (!inList || listType !== 'ul') {
          closeList();
          output.push('<ul>');
          inList = true;
          listType = 'ul';
        }
        output.push('<li>' + applyInline(line.slice(2)) + '</li>');
        continue;
      }

      // Ordered list
      if (/^\d+\. /.test(line)) {
        if (!inList || listType !== 'ol') {
          closeList();
          output.push('<ol>');
          inList = true;
          listType = 'ol';
        }
        output.push('<li>' + applyInline(line.replace(/^\d+\. /, '')) + '</li>');
        continue;
      }

      // Blank line
      if (!line.trim()) {
        closeList();
        continue;
      }

      // Paragraph
      closeList();
      output.push('<p>' + applyInline(line) + '</p>');
    }

    closeList();
    return output.join('\n');
  }

  window.MedPrep.markdown = { render: render, escapeHtml: escapeHtml };
})();
