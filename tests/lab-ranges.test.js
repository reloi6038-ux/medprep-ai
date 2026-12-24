/**
 * tests/lab-ranges.test.js
 * ---------------------------------------------------------------------------
 * Tests for the lab reference ranges feature.
 *   - Data integrity (39 tests, required fields, categories)
 *   - Markup + assets (page, CSS, JS)
 * ---------------------------------------------------------------------------
 */

process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../app');
const labs = require('../public/js/lab-ranges.js');

// ---------- Data integrity ----------

describe('Lab ranges — data shape', () => {
  test('exposes 39 tests', () => {
    expect(labs.list().length).toBe(39);
  });

  test('every test has required fields', () => {
    labs.list().forEach((t) => {
      expect(typeof t.id).toBe('string');
      expect(t.id.length).toBeGreaterThan(0);
      expect(typeof t.name).toBe('string');
      expect(t.name.length).toBeGreaterThan(0);
      expect(Array.isArray(t.ranges)).toBe(true);
      expect(t.ranges.length).toBeGreaterThanOrEqual(1);
      expect(typeof t.category).toBe('string');
      expect(typeof t.note).toBe('string');
      expect(t.note.length).toBeGreaterThan(5);
    });
  });

  test('every test id is unique', () => {
    const ids = labs.list().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every test ranges have value + unit fields', () => {
    labs.list().forEach((t) => {
      t.ranges.forEach((r) => {
        expect(typeof r.value).toBe('string');
        expect(r.value.length).toBeGreaterThan(0);
        expect(typeof r.unit).toBe('string');
      });
    });
  });

  test('every test references a valid category', () => {
    const validCats = labs.listCategories().map((c) => c.id);
    labs.list().forEach((t) => {
      expect(validCats).toContain(t.category);
    });
  });

  test('get() returns test by id', () => {
    const hb = labs.get('haemoglobin');
    expect(hb).toBeDefined();
    expect(hb.name).toBe('Haemoglobin');
    expect(hb.ranges.length).toBe(2); // Male + Female
  });

  test('get() returns null for unknown id', () => {
    expect(labs.get('not-a-real-test')).toBeNull();
  });

  test('listCategories returns category metadata', () => {
    const cats = labs.listCategories();
    expect(Array.isArray(cats)).toBe(true);
    expect(cats.length).toBeGreaterThanOrEqual(8);
    expect(cats.some((c) => c.id === 'haematology')).toBe(true);
    expect(cats.some((c) => c.id === 'abg')).toBe(true);
  });

  test('all 10 categories are used by at least one test', () => {
    const usedCats = new Set(labs.list().map((t) => t.category));
    labs.listCategories().forEach((c) => {
      expect(usedCats.has(c.id)).toBe(true);
    });
  });
});

describe('Lab ranges — data specifics', () => {
  test('haemoglobin has Male and Female ranges', () => {
    const hb = labs.get('haemoglobin');
    const labels = hb.ranges.map((r) => r.label);
    expect(labels).toContain('Male');
    expect(labels).toContain('Female');
  });

  test('potassium has critical values', () => {
    const k = labs.get('potassium');
    expect(k.criticalValues).toBeTruthy();
    expect(k.criticalValues).toContain('6.5');
  });

  test('WBC has aliases', () => {
    const wbc = labs.get('wbc');
    expect(Array.isArray(wbc.aliases)).toBe(true);
    expect(wbc.aliases).toContain('WBC');
  });

  test('ABG tests include both kPa and mmHg in ranges', () => {
    const pao2 = labs.get('pao2');
    expect(pao2.ranges[0].value).toMatch(/kPa/);
    expect(pao2.ranges[0].value).toMatch(/mmHg/);
  });

  test('ESR has age/sex stratified ranges', () => {
    const esr = labs.get('esr');
    expect(esr.ranges.length).toBe(4);
  });

  test('Creatinine has Male and Female ranges', () => {
    const cr = labs.get('creatinine');
    expect(cr.ranges.length).toBe(2);
  });

  test('HbA1c lists mmol/mol and % units', () => {
    const a1c = labs.get('hba1c');
    expect(a1c.ranges[0].unit).toContain('mmol/mol');
    expect(a1c.ranges[0].unit).toContain('%');
  });
});

// ---------- Markup ----------

describe('Lab ranges — frontend markup', () => {
  test('GET /labs returns HTML 200', async () => {
    const res = await request(app).get('/labs');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('labs page has all key elements', async () => {
    const res = await request(app).get('/labs');
    expect(res.text).toContain('data-labs-page');
    expect(res.text).toContain('data-lab-grid');
    expect(res.text).toContain('data-lab-search');
    expect(res.text).toContain('data-lab-categories');
    expect(res.text).toContain('data-lab-count');
    expect(res.text).toContain('data-lab-empty');
  });

  test('labs page has a reference-range disclaimer', async () => {
    const res = await request(app).get('/labs');
    expect(res.text).toMatch(/reference ranges vary by lab/i);
  });

  test('labs page has no inline scripts (CSP)', async () => {
    const res = await request(app).get('/labs');
    expect(res.text).not.toMatch(/<script>/);
  });

  test('labs page loads required scripts in right order', async () => {
    const res = await request(app).get('/labs');
    expect(res.text).toContain('/js/lab-ranges.js');
    expect(res.text).toContain('/js/labs-page.js');
    // lab-ranges.js must come before labs-page.js
    expect(res.text.indexOf('/js/lab-ranges.js')).toBeLessThan(
      res.text.indexOf('/js/labs-page.js')
    );
    expect(res.text).toContain('/js/toast.js');
    expect(res.text).toContain('/js/chrome.js');
  });
});

// ---------- Assets ----------

describe('Lab ranges — assets', () => {
  test('GET /js/lab-ranges.js returns 200', async () => {
    const res = await request(app).get('/js/lab-ranges.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('MedPrep.labRanges');
    expect(res.text).toContain('function list');
  });

  test('GET /js/labs-page.js returns 200', async () => {
    const res = await request(app).get('/js/labs-page.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('renderGrid');
    expect(res.text).toContain('renderCard');
    expect(res.text).toContain('filtered');
  });

  test('GET /css/labs.css returns 200', async () => {
    const res = await request(app).get('/css/labs.css');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
    expect(res.text).toContain('.lab-grid');
    expect(res.text).toContain('.lab-card');
    expect(res.text).toContain('.lab-card__critical');
    expect(res.text).toContain('.lab-range');
    expect(res.text).toContain('.lab-card--highlight');
  });
});

// ---------- Navigation + SW ----------

describe('Lab ranges — navigation + service worker', () => {
  test('chrome.js injects Labs nav link', async () => {
    const res = await request(app).get('/js/chrome.js');
    expect(res.text).toContain('href="/labs"');
    expect(res.text).toContain('Labs');
  });

  test('service worker caches /labs and lab assets', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("'/labs'");
    expect(res.text).toContain("'/js/lab-ranges.js'");
    expect(res.text).toContain("'/js/labs-page.js'");
    expect(res.text).toContain("'/css/labs.css'");
  });

  test('service worker CACHE_VERSION is v2', async () => {
    const res = await request(app).get('/service-worker.js');
    expect(res.text).toContain("medprep-v2");
  });
});
