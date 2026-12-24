/**
 * tests/sm2.test.js
 * ---------------------------------------------------------------------------
 * Pure unit tests for the SM-2 algorithm (public/js/sm2.js).
 * No DOM, no DB, no HTTP.
 * ---------------------------------------------------------------------------
 */

const sm2 = require('../public/js/sm2.js');

describe('SM-2 — newCardState', () => {
  test('starts with default easeFactor 2.5', () => {
    const s = sm2.newCardState('card-1');
    expect(s.easeFactor).toBe(2.5);
    expect(s.repetitions).toBe(0);
    expect(s.interval).toBe(0);
    expect(s.cardId).toBe('card-1');
    expect(s.totalReviews).toBe(0);
    expect(s.correctReviews).toBe(0);
  });

  test('is due immediately', () => {
    const s = sm2.newCardState('card-1');
    expect(sm2.isDue(s)).toBe(true);
  });
});

describe('SM-2 — rate: failures', () => {
  test('Again (q=1) resets repetitions to 0', () => {
    const prev = {
      cardId: 'c1',
      repetitions: 3,
      interval: 15,
      easeFactor: 2.5,
      totalReviews: 5,
      correctReviews: 5,
    };
    const next = sm2.rate(prev, 1);
    expect(next.repetitions).toBe(0);
    expect(next.interval).toBe(1);
  });

  test('Again lowers easeFactor but never below 1.3', () => {
    const prev = {
      cardId: 'c1',
      repetitions: 3,
      interval: 15,
      easeFactor: 1.5,
      totalReviews: 5,
      correctReviews: 5,
    };
    const next = sm2.rate(prev, 1);
    expect(next.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  test('failed reviews increment totalReviews but not correctReviews', () => {
    const prev = sm2.newCardState('c1');
    const next = sm2.rate(prev, 1);
    expect(next.totalReviews).toBe(1);
    expect(next.correctReviews).toBe(0);
  });
});

describe('SM-2 — rate: passes', () => {
  test('first successful review → interval 1 day', () => {
    const prev = sm2.newCardState('c1');
    const next = sm2.rate(prev, 4);
    expect(next.repetitions).toBe(1);
    expect(next.interval).toBe(1);
  });

  test('second successful review → interval 6 days', () => {
    let s = sm2.newCardState('c1');
    s = sm2.rate(s, 4);
    s = sm2.rate(s, 4);
    expect(s.repetitions).toBe(2);
    expect(s.interval).toBe(6);
  });

  test('third review → interval grows by easeFactor', () => {
    let s = sm2.newCardState('c1');
    s = sm2.rate(s, 4); // 1 day
    s = sm2.rate(s, 4); // 6 days
    const before = s.interval;
    const ef = s.easeFactor;
    s = sm2.rate(s, 4);
    expect(s.repetitions).toBe(3);
    expect(s.interval).toBe(Math.round(before * ef));
  });

  test('Hard (q=3) passes but lowers easeFactor', () => {
    const prev = {
      cardId: 'c1',
      repetitions: 1,
      interval: 1,
      easeFactor: 2.5,
      totalReviews: 1,
      correctReviews: 1,
    };
    const next = sm2.rate(prev, 3);
    expect(next.repetitions).toBe(2);
    expect(next.easeFactor).toBeLessThan(2.5);
    expect(next.correctReviews).toBe(2);
  });

  test('Good (q=4) keeps easeFactor unchanged', () => {
    const prev = {
      cardId: 'c1',
      repetitions: 1,
      interval: 1,
      easeFactor: 2.5,
      totalReviews: 1,
      correctReviews: 1,
    };
    const next = sm2.rate(prev, 4);
    expect(next.easeFactor).toBe(2.5);
  });

  test('Easy (q=5) increases easeFactor', () => {
    const prev = {
      cardId: 'c1',
      repetitions: 1,
      interval: 1,
      easeFactor: 2.5,
      totalReviews: 1,
      correctReviews: 1,
    };
    const next = sm2.rate(prev, 5);
    expect(next.easeFactor).toBeGreaterThan(2.5);
  });
});

describe('SM-2 — dueAt computation', () => {
  test('dueAt is interval days in the future', () => {
    const before = Date.now();
    const next = sm2.rate(sm2.newCardState('c1'), 4);
    const dueMs = new Date(next.dueAt).getTime();
    const diffDays = (dueMs - before) / sm2.DAY_MS;
    // First review → interval 1 day
    expect(Math.round(diffDays)).toBe(1);
  });

  test('dueAt is in the future (so isDue returns false)', () => {
    const next = sm2.rate(sm2.newCardState('c1'), 4);
    expect(sm2.isDue(next)).toBe(false);
  });
});

describe('SM-2 — isDue', () => {
  test('returns true for null state (new card)', () => {
    expect(sm2.isDue(null)).toBe(true);
  });

  test('returns true when dueAt is in the past', () => {
    const past = new Date(Date.now() - 1000).toISOString();
    expect(sm2.isDue({ cardId: 'c1', dueAt: past })).toBe(true);
  });

  test('returns false when dueAt is in the future', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(sm2.isDue({ cardId: 'c1', dueAt: future })).toBe(false);
  });

  test('accepts a custom "now" timestamp', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const later = Date.now() + 2 * 60 * 60 * 1000;
    expect(sm2.isDue({ cardId: 'c1', dueAt: future }, later)).toBe(true);
  });
});

describe('SM-2 — describeInterval', () => {
  test('null state → "due now"', () => {
    expect(sm2.describeInterval(null)).toBe('due now');
  });

  test('past dueAt → "overdue"', () => {
    const past = new Date(Date.now() - 3 * sm2.DAY_MS).toISOString();
    expect(sm2.describeInterval({ dueAt: past })).toContain('overdue');
  });

  test('future dueAt → "in X days"', () => {
    const future = new Date(Date.now() + 3 * sm2.DAY_MS).toISOString();
    expect(sm2.describeInterval({ dueAt: future })).toBe('in 3 days');
  });

  test('imminent dueAt → "in Xh"', () => {
    const soon = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    expect(sm2.describeInterval({ dueAt: soon })).toBe('in 2h');
  });
});

describe('SM-2 — QUALITY constants', () => {
  test('exposes expected quality levels', () => {
    expect(sm2.QUALITY.AGAIN).toBe(1);
    expect(sm2.QUALITY.HARD).toBe(3);
    expect(sm2.QUALITY.GOOD).toBe(4);
    expect(sm2.QUALITY.EASY).toBe(5);
  });
});
