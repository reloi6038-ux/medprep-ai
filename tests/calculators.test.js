/**
 * tests/calculators.test.js
 * ---------------------------------------------------------------------------
 * Tests for the clinical calculators feature (Phase 26.12).
 *   - Pure compute logic (34 unit tests across 15 calculators)
 *   - Markup + assets
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const calcs = require('../public/js/calculators.js');

// ---------- Algorithm tests ----------

describe('Calculators — list and lookup', () => {
  test('exposes 15 calculators', () => {
    expect(calcs.list().length).toBe(15);
  });

  test('get() returns a calculator by id', () => {
    const bmi = calcs.get('bmi');
    expect(bmi).toBeDefined();
    expect(bmi.name).toContain('Body Mass Index');
  });

  test('get() returns null for unknown id', () => {
    expect(calcs.get('nonexistent')).toBeNull();
  });

  test('compute() throws for unknown id', () => {
    expect(() => calcs.compute('nonexistent', {})).toThrow();
  });

  test('listCategories returns category metadata', () => {
    const cats = calcs.listCategories();
    expect(Array.isArray(cats)).toBe(true);
    expect(cats.length).toBeGreaterThanOrEqual(8);
    expect(cats.some((c) => c.id === 'emergency')).toBe(true);
  });
});

describe('Calculators — BMI', () => {
  test('normal weight (70kg, 175cm)', () => {
    const r = calcs.compute('bmi', { weight: 70, height: 175 });
    expect(r.valid).toBe(true);
    expect(r.score).toBeCloseTo(22.9, 1);
    expect(r.categoryLabel).toBe('Normal weight');
    expect(r.categoryColor).toBe('success');
  });

  test('underweight (45kg, 170cm)', () => {
    const r = calcs.compute('bmi', { weight: 45, height: 170 });
    expect(r.categoryLabel).toBe('Underweight');
    expect(r.categoryColor).toBe('warning');
  });

  test('obese class I (90kg, 170cm)', () => {
    const r = calcs.compute('bmi', { weight: 90, height: 170 });
    expect(r.categoryLabel).toBe('Class I obesity');
    expect(r.categoryColor).toBe('danger');
  });

  test('returns invalid without both inputs', () => {
    expect(calcs.compute('bmi', { weight: 70 }).valid).toBe(false);
    expect(calcs.compute('bmi', { height: 175 }).valid).toBe(false);
    expect(calcs.compute('bmi', {}).valid).toBe(false);
  });
});

describe('Calculators — BSA', () => {
  test('Mosteller formula (70kg, 175cm)', () => {
    const r = calcs.compute('bsa', { weight: 70, height: 175 });
    expect(r.valid).toBe(true);
    // √(175 × 70 / 3600) = √(3.4027…) = 1.84
    expect(r.score).toBeCloseTo(1.84, 1);
  });
});

describe('Calculators — GCS', () => {
  test('full score (E4 V5 M6 = 15)', () => {
    const r = calcs.compute('gcs', { eye: '4', verbal: '5', motor: '6' });
    expect(r.score).toBe(15);
    expect(r.categoryLabel).toBe('Mild');
  });

  test('moderate (E3 V4 M5 = 12)', () => {
    const r = calcs.compute('gcs', { eye: '3', verbal: '4', motor: '5' });
    expect(r.score).toBe(12);
    expect(r.categoryLabel).toBe('Moderate');
    expect(r.categoryColor).toBe('warning');
  });

  test('severe (E1 V1 M1 = 3)', () => {
    const r = calcs.compute('gcs', { eye: '1', verbal: '1', motor: '1' });
    expect(r.score).toBe(3);
    expect(r.categoryLabel).toBe('Severe');
    expect(r.categoryColor).toBe('danger');
    expect(r.interpretation).toMatch(/intubation/i);
  });
});

describe('Calculators — qSOFA', () => {
  test('0 points → low risk', () => {
    const r = calcs.compute('qsofa', {});
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low risk');
  });

  test('2 points → high risk', () => {
    const r = calcs.compute('qsofa', { rr: true, sbp: true });
    expect(r.score).toBe(2);
    expect(r.categoryLabel).toBe('High risk');
    expect(r.categoryColor).toBe('danger');
  });

  test('3 points → high risk', () => {
    const r = calcs.compute('qsofa', { rr: true, mentation: true, sbp: true });
    expect(r.score).toBe(3);
  });
});

describe('Calculators — CURB-65', () => {
  test('0 points → low risk, outpatient', () => {
    const r = calcs.compute('curb-65', { urea: 4 });
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low risk');
    expect(r.recommendations).toBeDefined();
  });

  test('2 points → moderate risk', () => {
    const r = calcs.compute('curb-65', {
      urea: 8, // >7 urea point
      age: true,
    });
    expect(r.score).toBe(2);
    expect(r.categoryLabel).toBe('Moderate risk');
  });

  test('4+ points → high risk, ICU consideration', () => {
    const r = calcs.compute('curb-65', {
      confusion: true,
      urea: 10,
      rr: true,
      bp: true,
    });
    expect(r.score).toBe(4);
    expect(r.categoryLabel).toBe('High risk');
    expect(r.interpretation).toMatch(/ICU/);
  });

  test('invalid without urea', () => {
    expect(calcs.compute('curb-65', {}).valid).toBe(false);
  });
});

describe('Calculators — CHA₂DS₂-VASc', () => {
  test('male age <65, no risk factors → score 0, low risk', () => {
    const r = calcs.compute('cha2ds2-vasc', { age: 'lt65', sex: 'male' });
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low risk');
  });

  test('female age <65, no risk factors → score 1, low risk (female sex alone)', () => {
    const r = calcs.compute('cha2ds2-vasc', { age: 'lt65', sex: 'female' });
    expect(r.score).toBe(1);
    expect(r.categoryLabel).toBe('Low risk');
  });

  test('male age 65-74 + HTN → score 2, high risk', () => {
    const r = calcs.compute('cha2ds2-vasc', {
      age: '65to74',
      sex: 'male',
      htn: true,
    });
    expect(r.score).toBe(2);
    expect(r.categoryLabel).toBe('High risk');
  });

  test('male age 75+ + stroke → score 4, high risk', () => {
    const r = calcs.compute('cha2ds2-vasc', {
      age: '75plus',
      sex: 'male',
      stroke: true,
    });
    expect(r.score).toBe(4);
    expect(r.categoryLabel).toBe('High risk');
    expect(r.interpretation).toMatch(/anticoagulation/i);
  });
});

describe('Calculators — HAS-BLED', () => {
  test('all false → score 0, low bleeding risk', () => {
    const r = calcs.compute('has-bled', {});
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low bleeding risk');
  });

  test('≥3 risk factors → high bleeding risk', () => {
    const r = calcs.compute('has-bled', {
      htn: true,
      renal: true,
      bleeding: true,
    });
    expect(r.score).toBe(3);
    expect(r.categoryLabel).toBe('High bleeding risk');
    expect(r.categoryColor).toBe('danger');
    expect(r.interpretation).toMatch(/not a reason to withhold/i);
  });
});

describe('Calculators — Wells DVT', () => {
  test('no risk factors → score 0 (low probability)', () => {
    const r = calcs.compute('wells-dvt', {});
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low probability');
  });

  test('alternative diagnosis subtracts 2', () => {
    const r = calcs.compute('wells-dvt', { cancer: true, alternative: true });
    expect(r.score).toBe(-1);
    expect(r.categoryLabel).toBe('Low probability');
  });

  test('≥3 positive criteria → high probability', () => {
    const r = calcs.compute('wells-dvt', {
      cancer: true,
      legSwollen: true,
      priorDVT: true,
    });
    expect(r.score).toBe(3);
    expect(r.categoryLabel).toBe('High probability');
  });
});

describe('Calculators — Wells PE', () => {
  test('no risk factors → score 0, PE unlikely', () => {
    const r = calcs.compute('wells-pe', {});
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('PE unlikely');
  });

  test('score >4 → PE likely', () => {
    const r = calcs.compute('wells-pe', {
      dvtSigns: true, // 3
      hr: true, // 1.5
      hemoptysis: true, // 1 → total 5.5
    });
    expect(r.score).toBe(5.5);
    expect(r.categoryLabel).toBe('PE likely');
    expect(r.scoreDisplay).toBe('5.5');
  });
});

describe('Calculators — Cockcroft-Gault', () => {
  test('male, age 40, weight 70, SCr 1.0 → CrCl ~97', () => {
    const r = calcs.compute('cockcroft-gault', {
      age: 40,
      weight: 70,
      scr: 1.0,
      sex: 'male',
    });
    expect(r.valid).toBe(true);
    expect(r.score).toBeCloseTo(97.2, 0);
  });

  test('female multiplier 0.85 applied', () => {
    const r = calcs.compute('cockcroft-gault', {
      age: 40,
      weight: 70,
      scr: 1.0,
      sex: 'female',
    });
    expect(r.score).toBeCloseTo(82.6, 0);
  });

  test('invalid without all three inputs', () => {
    expect(calcs.compute('cockcroft-gault', { age: 40, weight: 70 }).valid).toBe(false);
  });
});

describe('Calculators — Child-Pugh', () => {
  test('all lowest values → Class A, score 5', () => {
    const r = calcs.compute('child-pugh', {
      bilirubin: '1',
      albumin: '1',
      inr: '1',
      ascites: '1',
      enceph: '1',
    });
    expect(r.score).toBe(5);
    expect(r.categoryLabel).toBe('Class A');
  });

  test('all highest values → Class C, score 15', () => {
    const r = calcs.compute('child-pugh', {
      bilirubin: '3',
      albumin: '3',
      inr: '3',
      ascites: '3',
      enceph: '3',
    });
    expect(r.score).toBe(15);
    expect(r.categoryLabel).toBe('Class C');
    expect(r.details).toBeDefined();
  });
});

describe('Calculators — APGAR', () => {
  test('all 2s → score 10, normal', () => {
    const r = calcs.compute('apgar', {
      appearance: '2',
      pulse: '2',
      grimace: '2',
      activity: '2',
      respiration: '2',
    });
    expect(r.score).toBe(10);
    expect(r.categoryLabel).toBe('Normal');
  });

  test('all 0s → score 0, severely depressed', () => {
    const r = calcs.compute('apgar', {
      appearance: '0',
      pulse: '0',
      grimace: '0',
      activity: '0',
      respiration: '0',
    });
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Severely depressed');
  });
});

describe('Calculators — Centor/McIsaac', () => {
  test('adult with no criteria → score 0 (low risk)', () => {
    const r = calcs.compute('centor', { age: '15to44' });
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low risk');
  });

  test('child with all criteria → score 5', () => {
    const r = calcs.compute('centor', {
      exudate: true,
      lymph: true,
      fever: true,
      noCough: true,
      age: '3to14',
    });
    expect(r.score).toBe(5);
    expect(r.categoryLabel).toBe('High risk');
  });
});

describe('Calculators — Alvarado', () => {
  test('no criteria → score 0 (unlikely)', () => {
    const r = calcs.compute('alvarado', {});
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Unlikely');
  });

  test('tenderness + leukocytosis (2+2) plus 3 minor criteria → score 7 (probable)', () => {
    const r = calcs.compute('alvarado', {
      tenderness: true,
      leukocytosis: true,
      migratory: true,
      anorexia: true,
      nausea: true,
    });
    expect(r.score).toBe(7);
    expect(r.categoryLabel).toBe('Probable');
  });

  test('all criteria → score 10 (very probable)', () => {
    const r = calcs.compute('alvarado', {
      migratory: true,
      anorexia: true,
      nausea: true,
      tenderness: true,
      rebound: true,
      fever: true,
      leukocytosis: true,
      leftShift: true,
    });
    expect(r.score).toBe(10);
    expect(r.categoryLabel).toBe('Very probable');
  });
});

describe('Calculators — ABCD²', () => {
  test('all minimums → score 0 (low risk)', () => {
    const r = calcs.compute('abcd2', { clinical: '0', duration: '0' });
    expect(r.score).toBe(0);
    expect(r.categoryLabel).toBe('Low risk');
  });

  test('all maximums → score 7 (high risk)', () => {
    const r = calcs.compute('abcd2', {
      age: true,
      bp: true,
      clinical: '2',
      duration: '2',
      diabetes: true,
    });
    expect(r.score).toBe(7);
    expect(r.categoryLabel).toBe('High risk');
    expect(r.categoryColor).toBe('danger');
  });
});

// ---------- Markup + assets ----------

describe('Calculators — markup', () => {
  test('GET /calculators returns HTML 200', async () => {
    const res = await request(app).get('/calculators');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('calculators page has index + detail views', async () => {
    const res = await request(app).get('/calculators');
    expect(res.text).toContain('data-calculators-index');
    expect(res.text).toContain('data-calculator-detail');
    expect(res.text).toContain('data-calc-grid');
    expect(res.text).toContain('data-calc-search');
    expect(res.text).toContain('data-calc-categories');
    expect(res.text).toContain('data-calc-form');
    expect(res.text).toContain('data-calc-result');
    expect(res.text).toContain('data-calc-back');
  });

  test('detail view is hidden by default', async () => {
    const res = await request(app).get('/calculators');
    expect(res.text).toMatch(/data-calculator-detail[^>]*\bhidden/);
  });

  test('calculators page has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/calculators');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('calculators page loads calculators.js and calculators-page.js', async () => {
    const res = await request(app).get('/calculators');
    expect(res.text).toContain('/js/calculators.js');
    expect(res.text).toContain('/js/calculators-page.js');
  });

  test('calculators page loads chrome.js and toast.js', async () => {
    const res = await request(app).get('/calculators');
    expect(res.text).toContain('/js/chrome.js');
    expect(res.text).toContain('/js/toast.js');
  });
});

describe('Calculators — assets', () => {
  test('GET /js/calculators.js returns 200', async () => {
    const res = await request(app).get('/js/calculators.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.calculators');
    expect(res.text).toContain('function compute');
  });

  test('GET /js/calculators-page.js returns 200', async () => {
    const res = await request(app).get('/js/calculators-page.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderGrid');
    expect(res.text).toContain('showDetail');
    expect(res.text).toContain('recalculate');
  });

  test('GET /css/calculators.css returns 200', async () => {
    const res = await request(app).get('/css/calculators.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.calc-grid');
    expect(res.text).toContain('.calc-card');
    expect(res.text).toContain('.calc-form');
    expect(res.text).toContain('.calc-result');
    expect(res.text).toContain('.calc-field--bool');
  });
});

describe('Calculators — navigation', () => {
  test('chrome.js injects Calculators nav link', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('href="/calculators"');
    expect(res.text).toContain('Calculators');
  });
});
