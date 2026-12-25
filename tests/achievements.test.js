/**
 * tests/achievements.test.js
 * ---------------------------------------------------------------------------
 * Tests for the achievements / badges feature (Phase 26.19).
 *   - Badge definitions (12 badges, tier data)
 *   - Evaluation logic (pure, no DOM)
 *   - Progress calculation
 *   - Persistence helpers (mockable localStorage)
 *   - Markup + assets
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const ach = require('../public/js/achievements.js');

// In-memory localStorage shim so we can test the persistence logic
function makeMockStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    clear: () => { for (const k of Object.keys(data)) delete data[k]; },
  };
}

beforeEach(() => {
  global.localStorage = makeMockStorage();
});

// ---------- Definitions ----------

describe('Achievements — badge definitions', () => {
  test('has 12 badges', () => {
    expect(ach.list().length).toBe(12);
  });

  test('every badge has id, emoji, title, description, tier, test', () => {
    ach.list().forEach((b) => {
      expect(typeof b.id).toBe('string');
      expect(b.id.length).toBeGreaterThan(0);
      expect(typeof b.emoji).toBe('string');
      expect(typeof b.title).toBe('string');
      expect(typeof b.description).toBe('string');
      expect(['bronze', 'silver', 'gold']).toContain(b.tier);
      expect(typeof b.test).toBe('function');
    });
  });

  test('badge ids are unique', () => {
    const ids = ach.list().map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('get(id) returns the badge', () => {
    const b = ach.get('first_steps');
    expect(b).toBeDefined();
    expect(b.title).toBe('First steps');
  });

  test('get(unknown) returns null', () => {
    expect(ach.get('not-a-badge')).toBeNull();
  });
});

// ---------- Evaluation ----------

describe('Achievements — evaluation', () => {
  test('empty dashboard → no badges earned', () => {
    const r = ach.evaluate({ totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } });
    expect(r.earned).toEqual([]);
    expect(r.newlyEarned).toEqual([]);
    expect(r.locked.length).toBe(12);
  });

  test('1 quiz → first_steps unlocked', () => {
    const r = ach.evaluate({ totals: { quizzes: 1, questions: 3 }, streak: { longest: 0 } });
    expect(r.earned).toContain('first_steps');
    expect(r.newlyEarned).toContain('first_steps');
    expect(r.locked).not.toContain('first_steps');
  });

  test('10 quizzes → first_steps + getting_serious', () => {
    const r = ach.evaluate({ totals: { quizzes: 10, questions: 30 }, streak: { longest: 1 } });
    expect(r.earned).toContain('first_steps');
    expect(r.earned).toContain('getting_serious');
  });

  test('50 quizzes → veteran also unlocked', () => {
    const r = ach.evaluate({ totals: { quizzes: 50, questions: 200 }, streak: { longest: 5 } });
    expect(r.earned).toContain('veteran');
    expect(r.earned).toContain('streak_starter');
  });

  test('7-day streak → week_warrior unlocked', () => {
    const r = ach.evaluate({ totals: { quizzes: 5, questions: 50 }, streak: { longest: 7 } });
    expect(r.earned).toContain('week_warrior');
    expect(r.earned).toContain('streak_starter');
  });

  test('30-day streak → month_master unlocked', () => {
    const r = ach.evaluate({ totals: { quizzes: 5, questions: 50 }, streak: { longest: 30 } });
    expect(r.earned).toContain('month_master');
  });

  test('perfect score via meta.latestScore', () => {
    const r = ach.evaluate(
      { totals: { quizzes: 1, questions: 3 }, streak: { longest: 1 } },
      { latestScore: 100 }
    );
    expect(r.earned).toContain('perfect_score');
  });

  test('perfect score via recent sessions', () => {
    const r = ach.evaluate({
      totals: { quizzes: 1, questions: 3 },
      streak: { longest: 1 },
      recent: [{ scorePercentage: 100 }],
    });
    expect(r.earned).toContain('perfect_score');
  });

  test('100 questions → scholar; 500 → encyclopaedia', () => {
    const r1 = ach.evaluate({ totals: { quizzes: 5, questions: 100 }, streak: { longest: 1 } });
    expect(r1.earned).toContain('scholar');
    expect(r1.earned).not.toContain('encyclopaedia');

    const r2 = ach.evaluate({ totals: { quizzes: 20, questions: 500 }, streak: { longest: 1 } });
    expect(r2.earned).toContain('scholar');
    expect(r2.earned).toContain('encyclopaedia');
  });

  test('flashcardsReviewed meta → flashcard_fan', () => {
    const r = ach.evaluate(
      { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
      { flashcardsReviewed: 50 }
    );
    expect(r.earned).toContain('flashcard_fan');
  });

  test('assistantQuestions meta → curious_mind', () => {
    const r = ach.evaluate(
      { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
      { assistantQuestions: 10 }
    );
    expect(r.earned).toContain('curious_mind');
  });

  test('calculatorsTried meta → calculator_collector', () => {
    const r = ach.evaluate(
      { totals: { quizzes: 0, questions: 0 }, streak: { longest: 0 } },
      { calculatorsTried: 15 }
    );
    expect(r.earned).toContain('calculator_collector');
  });

  test('evaluating twice with same data does not re-mark newlyEarned', () => {
    const data = { totals: { quizzes: 1, questions: 3 }, streak: { longest: 1 } };
    const r1 = ach.evaluate(data);
    expect(r1.newlyEarned).toContain('first_steps');

    const r2 = ach.evaluate(data);
    expect(r2.earned).toContain('first_steps');
    expect(r2.newlyEarned).not.toContain('first_steps');
  });
});

// ---------- Progress ----------

describe('Achievements — progress', () => {
  test('first_steps progress with 0 quizzes → 0/1', () => {
    const p = ach.progressFor('first_steps', { totals: { quizzes: 0 } });
    expect(p).toEqual({ current: 0, target: 1, pct: 0 });
  });

  test('getting_serious progress with 5/10 quizzes → 0.5', () => {
    const p = ach.progressFor('getting_serious', { totals: { quizzes: 5 } });
    expect(p).toEqual({ current: 5, target: 10, pct: 0.5 });
  });

  test('progress caps at 1', () => {
    const p = ach.progressFor('first_steps', { totals: { quizzes: 99 } });
    expect(p.pct).toBe(1);
  });

  test('perfect_score has no numeric progress', () => {
    expect(ach.progressFor('perfect_score', { totals: { quizzes: 5 } })).toBeNull();
  });

  test('scholar progress with 40/100 questions', () => {
    const p = ach.progressFor('scholar', { totals: { questions: 40 } });
    expect(p).toEqual({ current: 40, target: 100, pct: 0.4 });
  });
});

// ---------- Persistence helpers ----------

describe('Achievements — persistence helpers', () => {
  test('incrementCount increases a counter', () => {
    expect(ach.getCount('flashcardsReviewed')).toBe(0);
    ach.incrementCount('flashcardsReviewed', 1);
    ach.incrementCount('flashcardsReviewed', 2);
    expect(ach.getCount('flashcardsReviewed')).toBe(3);
  });

  test('getEarned starts empty', () => {
    expect(ach.getEarned()).toEqual({});
  });

  test('markEarned persists a timestamp', () => {
    ach.markEarned('first_steps');
    const earned = ach.getEarned();
    expect(earned.first_steps).toBeTruthy();
    // Should be a valid ISO timestamp
    expect(isNaN(new Date(earned.first_steps).getTime())).toBe(false);
  });
});

// ---------- Frontend markup ----------

describe('Achievements — frontend markup', () => {
  test('dashboard has achievements section', async () => {
    const res = await request(app).get('/dashboard');
    expect(res.text).toContain('data-achievements-grid');
    expect(res.text).toContain('data-achievements-summary');
    expect(res.text).toContain('Achievements');
  });

  test('dedicated /achievements page exists', async () => {
    const res = await request(app).get('/achievements');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('data-achievements-grid');
    expect(res.text).toContain('data-achievements-summary');
  });

  test('achievements page loads required scripts', async () => {
    const res = await request(app).get('/achievements');
    expect(res.text).toContain('/js/achievements.js');
    expect(res.text).toContain('/js/achievements-ui.js');
    expect(res.text).toContain('/js/achievements-page.js');
  });

  test('achievements page has no inline scripts', async () => {
    const res = await request(app).get('/achievements');
    expect(res.text).not.toMatch(/<script>/);
  });
});

// ---------- CSS ----------

describe('Achievements — CSS', () => {
  test('GET /css/achievements.css returns 200', async () => {
    const res = await request(app).get('/css/achievements.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });

  test('achievements.css has all required classes', async () => {
    const res = await request(app).get('/css/achievements.css');
    expect(res.text).toContain('.achievements-grid');
    expect(res.text).toContain('.badge-card');
    expect(res.text).toContain('.badge-card--locked');
    expect(res.text).toContain('.badge-card--unlocked');
    expect(res.text).toContain('.badge-card--bronze');
    expect(res.text).toContain('.badge-card--silver');
    expect(res.text).toContain('.badge-card--gold');
    expect(res.text).toContain('.badge-card__progress');
  });

  test('achievements.css respects prefers-reduced-motion', async () => {
    const res = await request(app).get('/css/achievements.css');
    expect(res.text).toContain('prefers-reduced-motion');
  });

  test('achievements.css has print styles', async () => {
    const res = await request(app).get('/css/achievements.css');
    expect(res.text).toContain('@media print');
  });
});

// ---------- Wiring ----------

describe('Achievements — wiring', () => {
  test('dashboard.js renders achievements grid', async () => {
    const res = await request(app).get('/js/dashboard.js');
    expect(res.text).toContain('achievementsUI');
    expect(res.text).toContain('data-achievements-grid');
  });

  test('play.js checks achievements after results', async () => {
    const res = await request(app).get('/js/play.js');
    expect(res.text).toContain('achievementsUI');
  });

  test('flashcards.js increments flashcardsReviewed counter', async () => {
    const res = await request(app).get('/js/flashcards.js');
    expect(res.text).toContain("incrementCount('flashcardsReviewed'");
  });

  test('assistant.js increments assistantQuestions counter', async () => {
    const res = await request(app).get('/js/assistant.js');
    expect(res.text).toContain("incrementCount('assistantQuestions'");
  });

  test('calculators-page.js tracks unique calculators tried', async () => {
    const res = await request(app).get('/js/calculators-page.js');
    expect(res.text).toContain('calculatorsSeen');
  });

  test('chrome.js injects Achievements nav link', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('href="/achievements"');
    expect(res.text).toContain('Achievements');
  });
});

// ---------- Service worker ----------

describe('Achievements — service worker', () => {
  test('service worker caches achievements assets', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/css/achievements.css'");
    expect(res.text).toContain("'/js/achievements.js'");
    expect(res.text).toContain("'/js/achievements-ui.js'");
  });

  test('service worker CACHE_VERSION is v8', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain('medprep-v8');
  });
});
