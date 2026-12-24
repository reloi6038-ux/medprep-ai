/**
 * public/js/lab-ranges.js
 * ---------------------------------------------------------------------------
 * Lab reference ranges data. Pure data + lookup functions. No DOM, no network.
 *
 * Exports (dual):
 *   - window.MedPrep.labRanges
 *   - module.exports (for Jest)
 *
 * Each test entry:
 *   {
 *     id: slug,
 *     name: display name,
 *     aliases: [alternative names for search],
 *     category: one of CATEGORIES ids,
 *     ranges: [{ label?, value, unit }],
 *     criticalValues?: string  — shown as warning pill
 *     note: clinical interpretation
 *   }
 *
 * Values are UK/SI units where possible with conventional units inline for
 * ABG. Reference ranges vary by laboratory — the page shows a disclaimer.
 * ---------------------------------------------------------------------------
 */

(function (root) {
  'use strict';

  var CATEGORIES = [
    { id: 'haematology', label: 'Haematology' },
    { id: 'biochemistry', label: 'Biochemistry' },
    { id: 'liver', label: 'Liver' },
    { id: 'endocrine', label: 'Endocrine' },
    { id: 'cardiac', label: 'Cardiac' },
    { id: 'inflammatory', label: 'Inflammatory' },
    { id: 'lipids', label: 'Lipids' },
    { id: 'abg', label: 'ABG' },
    { id: 'vitamins', label: 'Vitamins' },
    { id: 'tumour-markers', label: 'Tumour markers' },
  ];

  var TESTS = [
    // ---------- Haematology ----------
    {
      id: 'haemoglobin',
      name: 'Haemoglobin',
      aliases: ['Hb', 'Hgb'],
      category: 'haematology',
      ranges: [
        { label: 'Male', value: '13.0–17.0', unit: 'g/dL' },
        { label: 'Female', value: '12.0–16.0', unit: 'g/dL' },
      ],
      criticalValues: '< 7 or > 20 g/dL',
      note: 'Anaemia: Hb < 13 (M) or < 12 (F). Classify by MCV; check B12/folate/iron studies.',
    },
    {
      id: 'wbc',
      name: 'White cell count',
      aliases: ['WBC', 'Leucocytes', 'White blood cells'],
      category: 'haematology',
      ranges: [{ value: '4.0–11.0', unit: '× 10⁹/L' }],
      criticalValues: '< 1.0 or > 30 × 10⁹/L',
      note: 'Neutrophilia: bacterial infection, steroids, stress. Neutropenia < 1.5 → check drug cause.',
    },
    {
      id: 'platelets',
      name: 'Platelets',
      aliases: ['Plt', 'Thrombocytes'],
      category: 'haematology',
      ranges: [{ value: '150–400', unit: '× 10⁹/L' }],
      criticalValues: '< 20 or > 1000 × 10⁹/L',
      note: 'Thrombocytopenia workup: FBC blood film, bleeding history, consider ITP, DIC.',
    },
    {
      id: 'mcv',
      name: 'Mean cell volume',
      aliases: ['MCV'],
      category: 'haematology',
      ranges: [{ value: '80–100', unit: 'fL' }],
      note: 'Microcytic (< 80): iron deficiency, thalassaemia, ACD. Macrocytic (> 100): B12/folate, alcohol, hypothyroid.',
    },
    {
      id: 'inr',
      name: 'INR',
      aliases: ['PT/INR', 'Prothrombin time'],
      category: 'haematology',
      ranges: [{ value: '0.8–1.2', unit: '' }],
      note: 'Therapeutic on warfarin: usually 2.0–3.0. Check liver function if prolonged.',
    },
    {
      id: 'aptt',
      name: 'APTT',
      aliases: ['PTT', 'Activated partial thromboplastin time'],
      category: 'haematology',
      ranges: [{ value: '25–35', unit: 'seconds' }],
      note: 'Prolonged: heparin, haemophilia, vWD, lupus anticoagulant.',
    },

    // ---------- Biochemistry ----------
    {
      id: 'sodium',
      name: 'Sodium',
      aliases: ['Na', 'Na+'],
      category: 'biochemistry',
      ranges: [{ value: '135–145', unit: 'mmol/L' }],
      criticalValues: '< 120 or > 160 mmol/L',
      note: 'Hyponatraemia: assess volume status, urine osmolality, urine Na+.',
    },
    {
      id: 'potassium',
      name: 'Potassium',
      aliases: ['K', 'K+'],
      category: 'biochemistry',
      ranges: [{ value: '3.5–5.0', unit: 'mmol/L' }],
      criticalValues: '< 2.5 or > 6.5 mmol/L',
      note: 'Hyperkalaemia > 6.5 with ECG changes → immediate treatment (calcium gluconate, insulin/dextrose).',
    },
    {
      id: 'bicarbonate',
      name: 'Bicarbonate',
      aliases: ['HCO3', 'HCO3-'],
      category: 'biochemistry',
      ranges: [{ value: '22–29', unit: 'mmol/L' }],
      note: 'Low → metabolic acidosis (anion gap: Na − Cl − HCO3-). High → metabolic alkalosis or compensation.',
    },
    {
      id: 'calcium',
      name: 'Calcium (total)',
      aliases: ['Ca', 'Total calcium'],
      category: 'biochemistry',
      ranges: [{ value: '2.20–2.60', unit: 'mmol/L' }],
      criticalValues: '< 1.9 or > 3.5 mmol/L',
      note: 'Corrected Ca = measured + 0.02 × (40 − albumin g/L). Ionised Ca more accurate in acid-base issues.',
    },
    {
      id: 'magnesium',
      name: 'Magnesium',
      aliases: ['Mg', 'Mg2+'],
      category: 'biochemistry',
      ranges: [{ value: '0.70–1.00', unit: 'mmol/L' }],
      note: 'Hypomagnesaemia: alcohol, diuretics, GI losses. Replace in refractory hypokalaemia or hypocalcaemia.',
    },
    {
      id: 'urea',
      name: 'Urea',
      aliases: ['Urea nitrogen', 'BUN'],
      category: 'biochemistry',
      ranges: [{ value: '2.5–7.8', unit: 'mmol/L' }],
      note: 'Urea:creatinine ratio > 100:1 → pre-renal. GI bleed raises urea.',
    },
    {
      id: 'creatinine',
      name: 'Creatinine',
      aliases: ['Cr', 'Serum creatinine'],
      category: 'biochemistry',
      ranges: [
        { label: 'Male', value: '60–110', unit: 'µmol/L' },
        { label: 'Female', value: '45–90', unit: 'µmol/L' },
      ],
      note: 'AKI: rise ≥ 26 µmol/L in 48h, or ≥ 1.5× baseline in 7 days, or urine < 0.5 mL/kg/h for 6h.',
    },
    {
      id: 'egfr',
      name: 'eGFR',
      aliases: ['Estimated GFR'],
      category: 'biochemistry',
      ranges: [{ value: '> 90', unit: 'mL/min/1.73m²' }],
      note: 'CKD if < 60 for ≥ 3 months. Stage by eGFR (G1–G5).',
    },

    // ---------- Liver ----------
    {
      id: 'alt',
      name: 'ALT',
      aliases: ['Alanine aminotransferase', 'SGPT'],
      category: 'liver',
      ranges: [
        { label: 'Male', value: '10–40', unit: 'U/L' },
        { label: 'Female', value: '7–35', unit: 'U/L' },
      ],
      note: 'Hepatocellular pattern. ALT > 1000: viral, ischaemic, drug-induced.',
    },
    {
      id: 'ast',
      name: 'AST',
      aliases: ['Aspartate aminotransferase', 'SGOT'],
      category: 'liver',
      ranges: [
        { label: 'Male', value: '10–40', unit: 'U/L' },
        { label: 'Female', value: '7–35', unit: 'U/L' },
      ],
      note: 'AST:ALT > 2 with raised GGT → think alcohol. AST also in muscle, heart.',
    },
    {
      id: 'alp',
      name: 'ALP',
      aliases: ['Alkaline phosphatase'],
      category: 'liver',
      ranges: [{ value: '30–130', unit: 'U/L' }],
      note: 'Cholestatic pattern. Check GGT to confirm hepatic origin. Also raised in bone disease, pregnancy.',
    },
    {
      id: 'ggt',
      name: 'GGT',
      aliases: ['Gamma-GT', 'Gamma-glutamyl transferase'],
      category: 'liver',
      ranges: [
        { label: 'Male', value: '11–50', unit: 'U/L' },
        { label: 'Female', value: '7–32', unit: 'U/L' },
      ],
      note: 'Sensitive to alcohol. Confirms hepatic origin of raised ALP.',
    },
    {
      id: 'bilirubin',
      name: 'Bilirubin',
      aliases: ['Total bilirubin'],
      category: 'liver',
      ranges: [{ value: '< 21', unit: 'µmol/L' }],
      note: 'Pre-hepatic (unconjugated), hepatic, or post-hepatic (conjugated). Check LFT pattern.',
    },
    {
      id: 'albumin',
      name: 'Albumin',
      aliases: ['Serum albumin'],
      category: 'liver',
      ranges: [{ value: '35–50', unit: 'g/L' }],
      note: 'Low: chronic liver disease, nephrotic syndrome, malnutrition, inflammation (negative acute phase).',
    },

    // ---------- Endocrine ----------
    {
      id: 'glucose',
      name: 'Fasting glucose',
      aliases: ['Fasting blood glucose', 'FBG'],
      category: 'endocrine',
      ranges: [{ value: '3.5–5.5', unit: 'mmol/L' }],
      note: 'Diabetes: fasting ≥ 7.0 on two occasions, or random ≥ 11.1 with symptoms. Pre-diabetes: 5.6–6.9.',
    },
    {
      id: 'hba1c',
      name: 'HbA1c',
      aliases: ['Glycated haemoglobin', 'A1c'],
      category: 'endocrine',
      ranges: [{ value: '< 42 (< 6.0)', unit: 'mmol/mol (%)' }],
      note: 'Diabetes: ≥ 48 mmol/mol (≥ 6.5%). Pre-diabetes: 42–47 (6.0–6.4%). Monitor every 3–6 months.',
    },
    {
      id: 'tsh',
      name: 'TSH',
      aliases: ['Thyroid stimulating hormone'],
      category: 'endocrine',
      ranges: [{ value: '0.4–4.0', unit: 'mU/L' }],
      note: 'Primary hypothyroidism: high TSH, low fT4. Subclinical: high TSH, normal fT4. Primary hyper: low TSH, high fT4.',
    },

    // ---------- Cardiac ----------
    {
      id: 'troponin-i',
      name: 'Troponin I',
      aliases: ['TnI', 'hs-TnI'],
      category: 'cardiac',
      ranges: [{ value: '< 0.04', unit: 'ng/mL' }],
      note: 'Ranges vary by assay. Acute MI: rise AND/OR fall with at least one value above 99th percentile URL.',
    },
    {
      id: 'bnp',
      name: 'BNP',
      aliases: ['B-type natriuretic peptide'],
      category: 'cardiac',
      ranges: [{ value: '< 100', unit: 'pg/mL' }],
      note: 'Heart failure unlikely if BNP < 100 (or NT-proBNP < 300). Elevated in HF, PE, renal failure, AF.',
    },
    {
      id: 'nt-probnp',
      name: 'NT-proBNP',
      aliases: ['N-terminal proBNP'],
      category: 'cardiac',
      ranges: [{ value: '< 125', unit: 'pg/mL (if < 75y)' }],
      note: 'Age-adjusted cut-offs: < 75y: < 125; 75y+: < 450. Rule-out test for HF.',
    },

    // ---------- Inflammatory ----------
    {
      id: 'crp',
      name: 'CRP',
      aliases: ['C-reactive protein'],
      category: 'inflammatory',
      ranges: [{ value: '< 5', unit: 'mg/L' }],
      note: 'Rises within 6h, peaks at 48h. > 100: consider bacterial infection. Serial trends more useful than single.',
    },
    {
      id: 'esr',
      name: 'ESR',
      aliases: ['Erythrocyte sedimentation rate'],
      category: 'inflammatory',
      ranges: [
        { label: 'Male < 50', value: '< 15', unit: 'mm/h' },
        { label: 'Female < 50', value: '< 20', unit: 'mm/h' },
        { label: 'Male ≥ 50', value: '< 20', unit: 'mm/h' },
        { label: 'Female ≥ 50', value: '< 30', unit: 'mm/h' },
      ],
      note: 'Non-specific. Useful in GCA, PMR, TB, myeloma. Rises slowly (weeks).',
    },

    // ---------- Lipids ----------
    {
      id: 'ldl',
      name: 'LDL cholesterol',
      aliases: ['LDL-C'],
      category: 'lipids',
      ranges: [{ value: '< 3.0', unit: 'mmol/L' }],
      note: 'Targets vary by cardiovascular risk. Secondary prevention often < 1.8 or < 1.4 mmol/L.',
    },
    {
      id: 'hdl',
      name: 'HDL cholesterol',
      aliases: ['HDL-C'],
      category: 'lipids',
      ranges: [
        { label: 'Male', value: '> 1.0', unit: 'mmol/L' },
        { label: 'Female', value: '> 1.2', unit: 'mmol/L' },
      ],
      note: 'Protective. Low HDL adds to ASCVD risk score.',
    },
    {
      id: 'triglycerides',
      name: 'Triglycerides',
      aliases: ['TG', 'TAG'],
      category: 'lipids',
      ranges: [{ value: '< 1.7', unit: 'mmol/L' }],
      note: 'Fasting sample preferred. Severe > 10 mmol/L → risk of pancreatitis.',
    },

    // ---------- ABG ----------
    {
      id: 'ph',
      name: 'Arterial pH',
      aliases: ['pH', 'Blood pH'],
      category: 'abg',
      ranges: [{ value: '7.35–7.45', unit: '' }],
      note: 'Acidaemia < 7.35, alkalaemia > 7.45. Check whether primary is respiratory or metabolic.',
    },
    {
      id: 'pao2',
      name: 'PaO₂',
      aliases: ['PaO2', 'Arterial oxygen'],
      category: 'abg',
      ranges: [{ value: '10.0–13.3 kPa (75–100 mmHg)', unit: '' }],
      note: 'On room air. Expected PaO₂ ≈ 100 – (age/3) in mmHg. P/F ratio < 300 → consider ARDS.',
    },
    {
      id: 'paco2',
      name: 'PaCO₂',
      aliases: ['PaCO2', 'Arterial CO₂'],
      category: 'abg',
      ranges: [{ value: '4.7–6.0 kPa (35–45 mmHg)', unit: '' }],
      note: 'High → hypoventilation (type 2 respiratory failure if PaO₂ also low). Low → hyperventilation.',
    },
    {
      id: 'lactate',
      name: 'Lactate',
      aliases: ['Serum lactate'],
      category: 'abg',
      ranges: [{ value: '0.5–2.0', unit: 'mmol/L' }],
      criticalValues: '> 4.0 mmol/L',
      note: 'Marker of tissue hypoperfusion. Lactate ≥ 2 → sepsis 3-hour bundle. Repeat after 2–4h.',
    },

    // ---------- Vitamins ----------
    {
      id: 'vitamin-d',
      name: 'Vitamin D (25-OH)',
      aliases: ['25-OH vitamin D', 'Cholecalciferol'],
      category: 'vitamins',
      ranges: [
        { label: 'Sufficient', value: '> 50', unit: 'nmol/L' },
        { label: 'Optimal', value: '75–125', unit: 'nmol/L' },
      ],
      note: 'Deficiency < 25. Insufficiency 25–50. Common in dark-skinned, housebound, obese patients.',
    },
    {
      id: 'vitamin-b12',
      name: 'Vitamin B12',
      aliases: ['B12', 'Cobalamin'],
      category: 'vitamins',
      ranges: [{ value: '200–900', unit: 'pg/mL' }],
      note: 'Borderline 150–300 → check MMA / homocysteine. Low in pernicious anaemia, vegan, terminal ileal disease.',
    },

    // ---------- Tumour markers ----------
    {
      id: 'psa',
      name: 'PSA',
      aliases: ['Prostate-specific antigen'],
      category: 'tumour-markers',
      ranges: [{ value: '< 4.0', unit: 'ng/mL' }],
      note: 'Age-adjusted cut-offs. Rises in BPH, prostatitis, DRE, ejaculation. Not diagnostic alone.',
    },
    {
      id: 'afp',
      name: 'AFP',
      aliases: ['Alpha-fetoprotein'],
      category: 'tumour-markers',
      ranges: [{ value: '< 10', unit: 'ng/mL' }],
      note: 'Raised in HCC, germ cell tumours, pregnancy. Used in HCC surveillance (with USS every 6 mo).',
    },
  ];

  // ---------- Public API ----------

  function list() {
    return TESTS.slice();
  }

  function get(id) {
    for (var i = 0; i < TESTS.length; i++) {
      if (TESTS[i].id === id) return TESTS[i];
    }
    return null;
  }

  function listCategories() {
    return CATEGORIES.slice();
  }

  var api = {
    list: list,
    get: get,
    listCategories: listCategories,
    CATEGORIES: CATEGORIES,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.MedPrep = root.MedPrep || {};
    root.MedPrep.labRanges = api;
  }
})(typeof window !== 'undefined' ? window : global);
