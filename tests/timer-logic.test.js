/**
 * tests/timer-logic.test.js
 * ---------------------------------------------------------------------------
 * Unit tests for public/js/timer.js. No DOM, no DB, no HTTP.
 * ---------------------------------------------------------------------------
 */

const timer = require('../public/js/timer.js');

describe('Phase 20 — timer.formatSeconds', () => {
  test('0 → 0:00', () => {
    expect(timer.formatSeconds(0)).toBe('0:00');
  });
  test('5 → 0:05', () => {
    expect(timer.formatSeconds(5)).toBe('0:05');
  });
  test('59 → 0:59', () => {
    expect(timer.formatSeconds(59)).toBe('0:59');
  });
  test('60 → 1:00', () => {
    expect(timer.formatSeconds(60)).toBe('1:00');
  });
  test('65 → 1:05', () => {
    expect(timer.formatSeconds(65)).toBe('1:05');
  });
  test('3600 → 60:00', () => {
    expect(timer.formatSeconds(3600)).toBe('60:00');
  });
  test('negative → 0:00', () => {
    expect(timer.formatSeconds(-5)).toBe('0:00');
  });
  test('non-number → 0:00', () => {
    expect(timer.formatSeconds(undefined)).toBe('0:00');
    expect(timer.formatSeconds(null)).toBe('0:00');
    expect(timer.formatSeconds(NaN)).toBe('0:00');
  });
});

describe('Phase 20 — timer.getRemainingMs', () => {
  test('computes correct remaining with epoch ms', () => {
    const now = 1_000_000;
    const future = now + 30_000;
    expect(timer.getRemainingMs(future, now)).toBe(30_000);
  });

  test('clamps to 0 when past', () => {
    expect(timer.getRemainingMs(1_000_000, 2_000_000)).toBe(0);
  });

  test('accepts ISO strings', () => {
    const now = '2026-01-01T10:00:00.000Z';
    const end = '2026-01-01T10:05:00.000Z';
    expect(timer.getRemainingMs(end, now)).toBe(5 * 60 * 1000);
  });

  test('accepts Date objects', () => {
    const now = new Date('2026-01-01T10:00:00.000Z');
    const end = new Date('2026-01-01T10:01:30.000Z');
    expect(timer.getRemainingMs(end, now)).toBe(90_000);
  });
});

describe('Phase 20 — timer.getWarningLevel', () => {
  const MIN = 60 * 1000;

  test('normal when more than 5 minutes remain', () => {
    expect(timer.getWarningLevel(6 * MIN)).toBe('normal');
    expect(timer.getWarningLevel(5 * MIN + 1)).toBe('normal');
  });

  test('warning at exactly 5 minutes', () => {
    expect(timer.getWarningLevel(5 * MIN)).toBe('warning');
  });

  test('warning between 1 and 5 minutes', () => {
    expect(timer.getWarningLevel(4 * MIN)).toBe('warning');
    expect(timer.getWarningLevel(1 * MIN + 1)).toBe('warning');
  });

  test('danger at exactly 1 minute', () => {
    expect(timer.getWarningLevel(1 * MIN)).toBe('danger');
  });

  test('danger below 1 minute', () => {
    expect(timer.getWarningLevel(30 * 1000)).toBe('danger');
    expect(timer.getWarningLevel(1)).toBe('danger');
  });

  test('expired at 0', () => {
    expect(timer.getWarningLevel(0)).toBe('expired');
  });

  test('expired for negative values', () => {
    expect(timer.getWarningLevel(-1)).toBe('expired');
    expect(timer.getWarningLevel(-1000)).toBe('expired');
  });
});
