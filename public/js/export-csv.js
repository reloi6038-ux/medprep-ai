/**
 * public/js/export-csv.js
 * ---------------------------------------------------------------------------
 * CSV export helpers. Turns arrays of objects into downloadable .csv files
 * with proper RFC 4180 escaping (quotes, commas, newlines).
 *
 * Exposes window.MedPrep.csv:
 *   toCsv(rows, columns)   → string  (CSV text)
 *   download(filename, rows, columns) → void  (triggers browser download)
 *
 * `columns` is an array of { key, label } or plain strings. If omitted, keys
 * are derived from the first row's own keys.
 * ---------------------------------------------------------------------------
 */

(function () {
  'use strict';

  window.MedPrep = window.MedPrep || {};

  function escapeCell(value) {
    if (value === null || value === undefined) return '';
    var str = String(value);

    // Protect against CSV injection — a cell starting with =, +, -, @ can
    // execute formulas in Excel. Prefix with a single quote.
    if (/^[=+\-@\t]/.test(str)) {
      str = "'" + str;
    }

    // If it contains a comma, quote, or newline — wrap in quotes and double
    // any internal quotes (RFC 4180)
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }

    return str;
  }

  function toCsv(rows, columns) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return columns
        ? columns.map(function (c) { return escapeCell(c.label || c); }).join(',') + '\n'
        : '';
    }

    // Derive columns if not provided
    if (!columns) {
      columns = Object.keys(rows[0]).map(function (k) {
        return { key: k, label: k };
      });
    } else {
      // Normalize: strings → { key, label }
      columns = columns.map(function (c) {
        return typeof c === 'string' ? { key: c, label: c } : { key: c.key, label: c.label || c.key };
      });
    }

    // Header
    var lines = [columns.map(function (c) { return escapeCell(c.label); }).join(',')];

    // Data rows
    rows.forEach(function (row) {
      var cells = columns.map(function (c) {
        return escapeCell(row[c.key]);
      });
      lines.push(cells.join(','));
    });

    return lines.join('\r\n') + '\r\n';
  }

  function download(filename, rows, columns) {
    var csv = toCsv(rows, columns);
    if (!csv) {
      if (window.MedPrep && window.MedPrep.toast) {
        window.MedPrep.toast.warning('Nothing to export');
      }
      return;
    }

    // Prepend BOM so Excel detects UTF-8 correctly
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);

    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'export.csv';
    a.style.position = 'fixed';
    a.style.top = '-9999px';
    document.body.appendChild(a);
    a.click();

    // Cleanup
    window.setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  window.MedPrep.csv = {
    toCsv: toCsv,
    download: download,
  };
})();
