/**
 * public/js/calculators.js
 * ---------------------------------------------------------------------------
 * Clinical calculator definitions + pure compute logic. No DOM, no network.
 *
 * Exports (dual):
 *   - window.MedPrep.calculators
 *   - module.exports (for Jest)
 *
 * Each calculator has:
 *   id          — unique slug
 *   name        — display title
 *   category    — one of CATEGORIES
 *   description — one-line summary
 *   fields      — array of field definitions
 *   compute(values) → result object
 *
 * Result object shape:
 *   {
 *     valid: true,
 *     score: number,           // the calculated value (BMI, total score, etc.)
 *     scoreDisplay: string,    // formatted for display
 *     scoreUnit: string,       // '', 'kg/m²', '/15', 'points', 'm²', etc.
 *     scoreLabel: string,      // optional small label above the score
 *     categoryLabel: string,   // e.g. 'Normal', 'High risk'
 *     categoryColor: string,   // 'success' | 'warning' | 'danger' | 'info' | 'neutral'
 *     interpretation: string,  // main clinical interpretation text
 *     details?: [{label, value}],       // optional breakdown
 *     recommendations?: [string],       // optional action items
 *   }
 *   Or: { valid: false, message: string }
 * ---------------------------------------------------------------------------
 */

(function (root) {
  'use strict';

  // ---------- Field factories ----------

  function numField(name, label, opts) {
    opts = opts || {};
    return {
      name: name,
      label: label,
      type: 'number',
      unit: opts.unit || '',
      min: opts.min === undefined ? 0 : opts.min,
      max: opts.max === undefined ? 99999 : opts.max,
      step: opts.step || 1,
      placeholder: opts.placeholder || '',
      defaultValue: opts.defaultValue === undefined ? '' : opts.defaultValue,
      hint: opts.hint || '',
    };
  }

  function boolField(name, label, opts) {
    opts = opts || {};
    return {
      name: name,
      label: label,
      type: 'bool',
      points: opts.points === undefined ? 1 : opts.points,
      hint: opts.hint || '',
    };
  }

  function selectField(name, label, options, opts) {
    opts = opts || {};
    return {
      name: name,
      label: label,
      type: 'select',
      options: options,
      defaultValue:
        opts.defaultValue === undefined
          ? options[0] && options[0].value
          : opts.defaultValue,
      hint: opts.hint || '',
    };
  }

  // ---------- Categories ----------

  var CATEGORIES = [
    { id: 'body-metrics', label: 'Body metrics' },
    { id: 'emergency', label: 'Emergency' },
    { id: 'cardiology', label: 'Cardiology' },
    { id: 'vte', label: 'VTE' },
    { id: 'renal', label: 'Renal' },
    { id: 'liver', label: 'Liver' },
    { id: 'paediatric', label: 'Paediatric' },
    { id: 'infection', label: 'Infection' },
    { id: 'surgery', label: 'Surgery' },
    { id: 'neurology', label: 'Neurology' },
  ];

  // ---------- Calculator definitions ----------

  var CALCULATORS = [
    // 1. BMI
    {
      id: 'bmi',
      name: 'Body Mass Index (BMI)',
      category: 'body-metrics',
      description: 'Classify weight status from weight and height',
      fields: [
        numField('weight', 'Weight', { unit: 'kg', min: 1, max: 500, step: 0.1 }),
        numField('height', 'Height', { unit: 'cm', min: 50, max: 250, step: 0.1 }),
      ],
      compute: function (v) {
        var w = parseFloat(v.weight);
        var h = parseFloat(v.height);
        if (!w || !h) return { valid: false, message: 'Enter weight and height' };
        var hM = h / 100;
        var bmi = w / (hM * hM);
        var rounded = Math.round(bmi * 10) / 10;

        var categoryLabel, categoryColor, interpretation;
        if (bmi < 18.5) {
          categoryLabel = 'Underweight';
          categoryColor = 'warning';
          interpretation = 'BMI < 18.5 is underweight. Consider evaluation for underlying causes.';
        } else if (bmi < 25) {
          categoryLabel = 'Normal weight';
          categoryColor = 'success';
          interpretation = 'BMI 18.5–24.9 is considered normal weight.';
        } else if (bmi < 30) {
          categoryLabel = 'Overweight';
          categoryColor = 'warning';
          interpretation = 'BMI 25–29.9 is overweight. Weight loss may reduce cardiometabolic risk.';
        } else if (bmi < 35) {
          categoryLabel = 'Class I obesity';
          categoryColor = 'danger';
          interpretation = 'BMI 30–34.9 is Class I obesity.';
        } else if (bmi < 40) {
          categoryLabel = 'Class II obesity';
          categoryColor = 'danger';
          interpretation = 'BMI 35–39.9 is Class II obesity.';
        } else {
          categoryLabel = 'Class III obesity';
          categoryColor = 'danger';
          interpretation = 'BMI ≥ 40 is Class III obesity (severe obesity).';
        }

        var healthyMin = Math.round(18.5 * hM * hM * 10) / 10;
        var healthyMax = Math.round(24.9 * hM * hM * 10) / 10;

        return {
          valid: true,
          score: rounded,
          scoreDisplay: rounded.toFixed(1),
          scoreUnit: 'kg/m²',
          scoreLabel: 'BMI',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
          details: [{ label: 'Healthy weight range', value: healthyMin + ' – ' + healthyMax + ' kg' }],
        };
      },
    },

    // 2. BSA (Mosteller)
    {
      id: 'bsa',
      name: 'Body Surface Area (Mosteller)',
      category: 'body-metrics',
      description: 'Chemotherapy and drug dosing calculation',
      fields: [
        numField('weight', 'Weight', { unit: 'kg', min: 1, max: 500, step: 0.1 }),
        numField('height', 'Height', { unit: 'cm', min: 30, max: 250, step: 0.1 }),
      ],
      compute: function (v) {
        var w = parseFloat(v.weight);
        var h = parseFloat(v.height);
        if (!w || !h) return { valid: false, message: 'Enter weight and height' };
        var bsa = Math.sqrt((h * w) / 3600);
        var rounded = Math.round(bsa * 100) / 100;
        return {
          valid: true,
          score: rounded,
          scoreDisplay: rounded.toFixed(2),
          scoreUnit: 'm²',
          scoreLabel: 'BSA',
          categoryLabel: 'Mosteller formula',
          categoryColor: 'info',
          interpretation: 'Used for chemotherapy dosing, cardiac index, and GFR indexing.',
          details: [{ label: 'Formula', value: '√(height × weight / 3600)' }],
        };
      },
    },

    // 3. GCS
    {
      id: 'gcs',
      name: 'Glasgow Coma Scale',
      category: 'emergency',
      description: 'Assess level of consciousness after head injury',
      fields: [
        selectField(
          'eye',
          'Eye opening (E)',
          [
            { value: '1', label: 'None', points: 1 },
            { value: '2', label: 'To pain', points: 2 },
            { value: '3', label: 'To speech', points: 3 },
            { value: '4', label: 'Spontaneous', points: 4 },
          ],
          { defaultValue: '4' }
        ),
        selectField(
          'verbal',
          'Verbal response (V)',
          [
            { value: '1', label: 'None', points: 1 },
            { value: '2', label: 'Incomprehensible sounds', points: 2 },
            { value: '3', label: 'Inappropriate words', points: 3 },
            { value: '4', label: 'Confused', points: 4 },
            { value: '5', label: 'Oriented', points: 5 },
          ],
          { defaultValue: '5' }
        ),
        selectField(
          'motor',
          'Motor response (M)',
          [
            { value: '1', label: 'None', points: 1 },
            { value: '2', label: 'Extension to pain', points: 2 },
            { value: '3', label: 'Flexion to pain', points: 3 },
            { value: '4', label: 'Withdraws from pain', points: 4 },
            { value: '5', label: 'Localises pain', points: 5 },
            { value: '6', label: 'Obeys commands', points: 6 },
          ],
          { defaultValue: '6' }
        ),
      ],
      compute: function (v) {
        var e = parseInt(v.eye, 10) || 0;
        var vb = parseInt(v.verbal, 10) || 0;
        var m = parseInt(v.motor, 10) || 0;
        if (!e || !vb || !m) return { valid: false, message: 'Select all three components' };
        var total = e + vb + m;

        var categoryLabel, categoryColor, interpretation;
        if (total >= 13) {
          categoryLabel = 'Mild';
          categoryColor = 'success';
          interpretation = 'GCS 13–15: mild head injury.';
        } else if (total >= 9) {
          categoryLabel = 'Moderate';
          categoryColor = 'warning';
          interpretation = 'GCS 9–12: moderate head injury. Close monitoring required.';
        } else {
          categoryLabel = 'Severe';
          categoryColor = 'danger';
          interpretation = 'GCS ≤ 8: severe head injury. Consider definitive airway protection (intubation).';
        }

        return {
          valid: true,
          score: total,
          scoreDisplay: String(total),
          scoreUnit: '/15',
          scoreLabel: 'GCS',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
          details: [
            { label: 'Eye (E)', value: String(e) },
            { label: 'Verbal (V)', value: String(vb) },
            { label: 'Motor (M)', value: String(m) },
          ],
        };
      },
    },

    // 4. qSOFA
    {
      id: 'qsofa',
      name: 'qSOFA (Sepsis screening)',
      category: 'emergency',
      description: 'Quick sepsis-related organ failure assessment',
      fields: [
        boolField('rr', 'Respiratory rate ≥ 22/min'),
        boolField('mentation', 'Altered mentation (GCS < 15)'),
        boolField('sbp', 'Systolic BP ≤ 100 mmHg'),
      ],
      compute: function (v) {
        var score =
          (v.rr ? 1 : 0) + (v.mentation ? 1 : 0) + (v.sbp ? 1 : 0);
        var categoryLabel, categoryColor, interpretation;
        if (score >= 2) {
          categoryLabel = 'High risk';
          categoryColor = 'danger';
          interpretation =
            'qSOFA ≥ 2: high risk of poor outcome in suspected sepsis. Escalate for urgent assessment.';
        } else {
          categoryLabel = 'Low risk';
          categoryColor = 'success';
          interpretation = 'qSOFA < 2: low risk. Continue assessment per local sepsis protocol.';
        }
        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/3',
          scoreLabel: 'qSOFA',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 5. CURB-65
    {
      id: 'curb-65',
      name: 'CURB-65 (Pneumonia severity)',
      category: 'infection',
      description: 'Community-acquired pneumonia severity and admission decision',
      fields: [
        boolField('confusion', 'Confusion (new disorientation)'),
        numField('urea', 'Urea', { unit: 'mmol/L', min: 0, max: 100, step: 0.1, placeholder: 'e.g. 6.5' }),
        boolField('rr', 'Respiratory rate ≥ 30/min'),
        boolField('bp', 'Systolic BP < 90 or diastolic BP ≤ 60 mmHg'),
        boolField('age', 'Age ≥ 65 years'),
      ],
      compute: function (v) {
        var urea = parseFloat(v.urea);
        if (isNaN(urea)) return { valid: false, message: 'Enter urea (mmol/L)' };
        var ureaFlag = urea > 7 ? 1 : 0;
        var score =
          (v.confusion ? 1 : 0) +
          ureaFlag +
          (v.rr ? 1 : 0) +
          (v.bp ? 1 : 0) +
          (v.age ? 1 : 0);

        var categoryLabel, categoryColor, interpretation, recommendations;
        if (score <= 1) {
          categoryLabel = 'Low risk';
          categoryColor = 'success';
          interpretation = 'CURB-65 0–1: low risk. Suitable for outpatient management.';
          recommendations = ['Consider oral antibiotics as outpatient'];
        } else if (score === 2) {
          categoryLabel = 'Moderate risk';
          categoryColor = 'warning';
          interpretation =
            'CURB-65 2: moderate risk. Consider short inpatient admission or supervised outpatient care.';
          recommendations = ['Consider hospital admission', 'IV antibiotics if admitted'];
        } else {
          categoryLabel = 'High risk';
          categoryColor = 'danger';
          interpretation = 'CURB-65 ≥ 3: severe pneumonia. Urgent admission; assess for ICU.';
          recommendations = ['Admit urgently', 'Consider ICU evaluation if score ≥ 4'];
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/5',
          scoreLabel: 'CURB-65',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
          recommendations: recommendations,
          details: [{ label: 'Urea > 7 mmol/L', value: ureaFlag ? 'Yes' : 'No' }],
        };
      },
    },

    // 6. CHA2DS2-VASc
    {
      id: 'cha2ds2-vasc',
      name: 'CHA₂DS₂-VASc',
      category: 'cardiology',
      description: 'Stroke risk in non-valvular atrial fibrillation',
      fields: [
        selectField(
          'age',
          'Age',
          [
            { value: 'lt65', label: 'Under 65', points: 0 },
            { value: '65to74', label: '65–74 years', points: 1 },
            { value: '75plus', label: '75 years or older', points: 2 },
          ],
          { defaultValue: 'lt65' }
        ),
        selectField(
          'sex',
          'Sex',
          [
            { value: 'male', label: 'Male', points: 0 },
            { value: 'female', label: 'Female', points: 1 },
          ],
          { defaultValue: 'male' }
        ),
        boolField('chf', 'Congestive heart failure'),
        boolField('htn', 'Hypertension'),
        boolField('dm', 'Diabetes mellitus'),
        boolField('stroke', 'Prior stroke / TIA / thromboembolism', { points: 2 }),
        boolField('vascular', 'Vascular disease (prior MI, PAD, aortic plaque)'),
      ],
      compute: function (v) {
        var agePoints = 0;
        if (v.age === '65to74') agePoints = 1;
        else if (v.age === '75plus') agePoints = 2;

        var sexPoints = v.sex === 'female' ? 1 : 0;
        var score =
          agePoints +
          sexPoints +
          (v.chf ? 1 : 0) +
          (v.htn ? 1 : 0) +
          (v.dm ? 1 : 0) +
          (v.stroke ? 2 : 0) +
          (v.vascular ? 1 : 0);

        var isFemale = v.sex === 'female';
        var categoryLabel, categoryColor, interpretation;

        var trulyLow = (!isFemale && score === 0) || (isFemale && score === 1);
        var moderate = (!isFemale && score === 1) || (isFemale && score === 2);

        if (trulyLow) {
          categoryLabel = 'Low risk';
          categoryColor = 'success';
          interpretation = 'Low stroke risk. No anticoagulation needed.';
        } else if (moderate) {
          categoryLabel = 'Moderate risk';
          categoryColor = 'warning';
          interpretation =
            'Consider anticoagulation — individualise based on bleeding risk and patient preference.';
        } else {
          categoryLabel = 'High risk';
          categoryColor = 'danger';
          interpretation =
            'Anticoagulation recommended (DOAC preferred over warfarin where suitable).';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/9',
          scoreLabel: 'CHA₂DS₂-VASc',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 7. HAS-BLED
    {
      id: 'has-bled',
      name: 'HAS-BLED',
      category: 'cardiology',
      description: 'Bleeding risk on anticoagulation',
      fields: [
        boolField('htn', 'Hypertension (SBP > 160 mmHg)'),
        boolField('renal', 'Abnormal renal function (dialysis, transplant, Cr > 2.26 mg/dL)'),
        boolField('liver', 'Abnormal liver function (cirrhosis, bilirubin > 2× ULN, AST/ALT > 3× ULN)'),
        boolField('stroke', 'Prior stroke'),
        boolField('bleeding', 'Bleeding history or predisposition'),
        boolField('labileINR', 'Labile INR (TTR < 60%)'),
        boolField('elderly', 'Age > 65 years'),
        boolField('drugs', 'Concomitant drugs (antiplatelet / NSAID)'),
        boolField('alcohol', 'Alcohol (≥ 8 units/week)'),
      ],
      compute: function (v) {
        var score = 0;
        ['htn', 'renal', 'liver', 'stroke', 'bleeding', 'labileINR', 'elderly', 'drugs', 'alcohol'].forEach(function (k) {
          if (v[k]) score += 1;
        });

        var categoryLabel, categoryColor, interpretation;
        if (score >= 3) {
          categoryLabel = 'High bleeding risk';
          categoryColor = 'danger';
          interpretation =
            'HAS-BLED ≥ 3: high bleeding risk. Address modifiable factors; regular review required. Not a reason to withhold anticoagulation.';
        } else if (score === 2) {
          categoryLabel = 'Moderate bleeding risk';
          categoryColor = 'warning';
          interpretation = 'HAS-BLED 2: moderate bleeding risk. Monitor closely.';
        } else {
          categoryLabel = 'Low bleeding risk';
          categoryColor = 'success';
          interpretation = 'HAS-BLED 0–1: low bleeding risk.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/9',
          scoreLabel: 'HAS-BLED',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 8. Wells DVT
    {
      id: 'wells-dvt',
      name: 'Wells criteria — DVT',
      category: 'vte',
      description: 'Pre-test probability of deep vein thrombosis',
      fields: [
        boolField('cancer', 'Active cancer (treatment within 6 months or palliative)'),
        boolField('paralysis', 'Paralysis, paresis, or recent plaster immobilisation'),
        boolField('bedridden', 'Bedridden > 3 days or major surgery < 12 weeks'),
        boolField('tenderness', 'Localised tenderness along deep venous system'),
        boolField('legSwollen', 'Entire leg swollen'),
        boolField('calfDifference', 'Calf swelling > 3 cm vs asymptomatic leg'),
        boolField('pittingEdema', 'Pitting oedema confined to symptomatic leg'),
        boolField('collateral', 'Collateral superficial veins (non-varicose)'),
        boolField('priorDVT', 'Previously documented DVT'),
        boolField('alternative', 'Alternative diagnosis at least as likely', { points: -2 }),
      ],
      compute: function (v) {
        var positives = [
          'cancer',
          'paralysis',
          'bedridden',
          'tenderness',
          'legSwollen',
          'calfDifference',
          'pittingEdema',
          'collateral',
          'priorDVT',
        ];
        var score = 0;
        positives.forEach(function (k) {
          if (v[k]) score += 1;
        });
        if (v.alternative) score -= 2;

        var categoryLabel, categoryColor, interpretation;
        if (score <= 0) {
          categoryLabel = 'Low probability';
          categoryColor = 'success';
          interpretation = 'Wells ≤ 0: low probability. D-dimer testing can safely rule out DVT.';
        } else if (score <= 2) {
          categoryLabel = 'Moderate probability';
          categoryColor = 'warning';
          interpretation = 'Wells 1–2: moderate probability. D-dimer testing recommended.';
        } else {
          categoryLabel = 'High probability';
          categoryColor = 'danger';
          interpretation = 'Wells ≥ 3: high probability. Consider ultrasound; D-dimer alone is not sufficient.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: 'points',
          scoreLabel: 'Wells DVT',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 9. Wells PE
    {
      id: 'wells-pe',
      name: 'Wells criteria — PE',
      category: 'vte',
      description: 'Pre-test probability of pulmonary embolism',
      fields: [
        boolField('dvtSigns', 'Clinical signs of DVT', { points: 3 }),
        boolField('peLikely', 'Alternative diagnosis less likely than PE', { points: 3 }),
        boolField('hr', 'Heart rate > 100 bpm', { points: 1.5 }),
        boolField('immobilization', 'Immobilisation or surgery in previous 4 weeks', { points: 1.5 }),
        boolField('priorVTE', 'Previous DVT/PE', { points: 1.5 }),
        boolField('hemoptysis', 'Haemoptysis', { points: 1 }),
        boolField('malignancy', 'Active malignancy', { points: 1 }),
      ],
      compute: function (v) {
        var score = 0;
        if (v.dvtSigns) score += 3;
        if (v.peLikely) score += 3;
        if (v.hr) score += 1.5;
        if (v.immobilization) score += 1.5;
        if (v.priorVTE) score += 1.5;
        if (v.hemoptysis) score += 1;
        if (v.malignancy) score += 1;

        var display = score % 1 === 0 ? String(score) : score.toFixed(1);

        var categoryLabel, categoryColor, interpretation;
        if (score <= 4) {
          categoryLabel = 'PE unlikely';
          categoryColor = 'success';
          interpretation = 'Wells ≤ 4: PE unlikely. Consider D-dimer testing to rule out PE.';
        } else {
          categoryLabel = 'PE likely';
          categoryColor = 'danger';
          interpretation = 'Wells > 4: PE likely. Consider CT pulmonary angiography.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: display,
          scoreUnit: 'points',
          scoreLabel: 'Wells PE',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 10. Cockcroft-Gault
    {
      id: 'cockcroft-gault',
      name: 'Cockcroft-Gault (Creatinine clearance)',
      category: 'renal',
      description: 'Estimate creatinine clearance for drug dosing',
      fields: [
        numField('age', 'Age', { unit: 'years', min: 1, max: 120, step: 1 }),
        numField('weight', 'Weight', { unit: 'kg', min: 1, max: 500, step: 0.1 }),
        numField('scr', 'Serum creatinine', { unit: 'mg/dL', min: 0.1, max: 20, step: 0.01, placeholder: 'e.g. 1.0' }),
        selectField(
          'sex',
          'Sex',
          [
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
          ],
          { defaultValue: 'male' }
        ),
      ],
      compute: function (v) {
        var age = parseFloat(v.age);
        var weight = parseFloat(v.weight);
        var scr = parseFloat(v.scr);
        if (!age || !weight || !scr) return { valid: false, message: 'Enter age, weight, and creatinine' };
        var crcl = ((140 - age) * weight) / (72 * scr);
        if (v.sex === 'female') crcl = crcl * 0.85;
        var rounded = Math.round(crcl * 10) / 10;

        var categoryLabel, categoryColor;
        if (crcl >= 90) {
          categoryLabel = 'Normal';
          categoryColor = 'success';
        } else if (crcl >= 60) {
          categoryLabel = 'Mild impairment';
          categoryColor = 'info';
        } else if (crcl >= 30) {
          categoryLabel = 'Moderate impairment';
          categoryColor = 'warning';
        } else if (crcl >= 15) {
          categoryLabel = 'Severe impairment';
          categoryColor = 'danger';
        } else {
          categoryLabel = 'Kidney failure';
          categoryColor = 'danger';
        }

        return {
          valid: true,
          score: rounded,
          scoreDisplay: rounded.toFixed(1),
          scoreUnit: 'mL/min',
          scoreLabel: 'CrCl',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation:
            'Use for drug dosing decisions. Formula: ((140 − age) × weight) / (72 × SCr), × 0.85 if female.',
          details: [{ label: 'Formula', value: 'Cockcroft-Gault' }],
        };
      },
    },

    // 11. Child-Pugh
    {
      id: 'child-pugh',
      name: 'Child-Pugh score',
      category: 'liver',
      description: 'Cirrhosis severity and prognosis',
      fields: [
        selectField(
          'bilirubin',
          'Total bilirubin',
          [
            { value: '1', label: '< 2 mg/dL (< 34 µmol/L)', points: 1 },
            { value: '2', label: '2–3 mg/dL (34–51 µmol/L)', points: 2 },
            { value: '3', label: '> 3 mg/dL (> 51 µmol/L)', points: 3 },
          ],
          { defaultValue: '1' }
        ),
        selectField(
          'albumin',
          'Serum albumin',
          [
            { value: '1', label: '> 3.5 g/dL', points: 1 },
            { value: '2', label: '2.8–3.5 g/dL', points: 2 },
            { value: '3', label: '< 2.8 g/dL', points: 3 },
          ],
          { defaultValue: '1' }
        ),
        selectField(
          'inr',
          'INR',
          [
            { value: '1', label: '< 1.7', points: 1 },
            { value: '2', label: '1.7–2.3', points: 2 },
            { value: '3', label: '> 2.3', points: 3 },
          ],
          { defaultValue: '1' }
        ),
        selectField(
          'ascites',
          'Ascites',
          [
            { value: '1', label: 'None', points: 1 },
            { value: '2', label: 'Mild / controlled with diuretics', points: 2 },
            { value: '3', label: 'Moderate–severe / refractory', points: 3 },
          ],
          { defaultValue: '1' }
        ),
        selectField(
          'enceph',
          'Hepatic encephalopathy',
          [
            { value: '1', label: 'None', points: 1 },
            { value: '2', label: 'Grade 1–2', points: 2 },
            { value: '3', label: 'Grade 3–4', points: 3 },
          ],
          { defaultValue: '1' }
        ),
      ],
      compute: function (v) {
        var score =
          (parseInt(v.bilirubin, 10) || 1) +
          (parseInt(v.albumin, 10) || 1) +
          (parseInt(v.inr, 10) || 1) +
          (parseInt(v.ascites, 10) || 1) +
          (parseInt(v.enceph, 10) || 1);

        var categoryLabel, categoryColor, interpretation, survival;
        if (score <= 6) {
          categoryLabel = 'Class A';
          categoryColor = 'success';
          interpretation = 'Child-Pugh A: well-compensated cirrhosis.';
          survival = '1-year survival ~100%, 2-year ~85%';
        } else if (score <= 9) {
          categoryLabel = 'Class B';
          categoryColor = 'warning';
          interpretation = 'Child-Pugh B: significant hepatic dysfunction.';
          survival = '1-year survival ~80%, 2-year ~60%';
        } else {
          categoryLabel = 'Class C';
          categoryColor = 'danger';
          interpretation = 'Child-Pugh C: decompensated cirrhosis.';
          survival = '1-year survival ~45%, 2-year ~35%';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/15',
          scoreLabel: 'Child-Pugh',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
          details: [{ label: 'Estimated survival', value: survival }],
        };
      },
    },

    // 12. APGAR
    {
      id: 'apgar',
      name: 'APGAR score',
      category: 'paediatric',
      description: 'Newborn condition at 1 and 5 minutes',
      fields: [
        selectField(
          'appearance',
          'Appearance (skin colour)',
          [
            { value: '0', label: 'Pale / blue all over', points: 0 },
            { value: '1', label: 'Pink body, blue extremities', points: 1 },
            { value: '2', label: 'Completely pink', points: 2 },
          ],
          { defaultValue: '2' }
        ),
        selectField(
          'pulse',
          'Pulse',
          [
            { value: '0', label: 'Absent', points: 0 },
            { value: '1', label: '< 100 bpm', points: 1 },
            { value: '2', label: '≥ 100 bpm', points: 2 },
          ],
          { defaultValue: '2' }
        ),
        selectField(
          'grimace',
          'Grimace (reflex irritability)',
          [
            { value: '0', label: 'No response', points: 0 },
            { value: '1', label: 'Grimace', points: 1 },
            { value: '2', label: 'Cry, cough, or sneeze', points: 2 },
          ],
          { defaultValue: '2' }
        ),
        selectField(
          'activity',
          'Activity (muscle tone)',
          [
            { value: '0', label: 'Floppy', points: 0 },
            { value: '1', label: 'Some flexion', points: 1 },
            { value: '2', label: 'Active movement', points: 2 },
          ],
          { defaultValue: '2' }
        ),
        selectField(
          'respiration',
          'Respiration',
          [
            { value: '0', label: 'Absent', points: 0 },
            { value: '1', label: 'Slow / irregular', points: 1 },
            { value: '2', label: 'Good cry', points: 2 },
          ],
          { defaultValue: '2' }
        ),
      ],
      compute: function (v) {
        var score =
          (parseInt(v.appearance, 10) || 0) +
          (parseInt(v.pulse, 10) || 0) +
          (parseInt(v.grimace, 10) || 0) +
          (parseInt(v.activity, 10) || 0) +
          (parseInt(v.respiration, 10) || 0);

        var categoryLabel, categoryColor, interpretation;
        if (score >= 7) {
          categoryLabel = 'Normal';
          categoryColor = 'success';
          interpretation = 'APGAR 7–10: normal. Routine newborn care.';
        } else if (score >= 4) {
          categoryLabel = 'Moderately depressed';
          categoryColor = 'warning';
          interpretation = 'APGAR 4–6: moderately depressed. Neonatal support required.';
        } else {
          categoryLabel = 'Severely depressed';
          categoryColor = 'danger';
          interpretation = 'APGAR 0–3: severely depressed. Immediate resuscitation.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/10',
          scoreLabel: 'APGAR',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 13. Centor/McIsaac
    {
      id: 'centor',
      name: 'Centor / McIsaac score',
      category: 'infection',
      description: 'Streptococcal pharyngitis probability',
      fields: [
        boolField('exudate', 'Tonsillar exudate or swelling'),
        boolField('lymph', 'Tender anterior cervical lymphadenopathy'),
        boolField('fever', 'Fever > 38 °C'),
        boolField('noCough', 'Absence of cough'),
        selectField(
          'age',
          'Age',
          [
            { value: '3to14', label: '3–14 years', points: 1 },
            { value: '15to44', label: '15–44 years', points: 0 },
            { value: '45plus', label: '≥ 45 years', points: -1 },
          ],
          { defaultValue: '15to44' }
        ),
      ],
      compute: function (v) {
        var agePoints = 0;
        if (v.age === '3to14') agePoints = 1;
        else if (v.age === '45plus') agePoints = -1;

        var score =
          (v.exudate ? 1 : 0) +
          (v.lymph ? 1 : 0) +
          (v.fever ? 1 : 0) +
          (v.noCough ? 1 : 0) +
          agePoints;

        var categoryLabel, categoryColor, interpretation;
        if (score <= 0) {
          categoryLabel = 'Low risk';
          categoryColor = 'success';
          interpretation = 'Score ≤ 0: no testing or antibiotics recommended.';
        } else if (score <= 3) {
          categoryLabel = 'Moderate risk';
          categoryColor = 'warning';
          interpretation =
            'Score 1–3: consider rapid streptococcal testing. Antibiotics only if positive.';
        } else {
          categoryLabel = 'High risk';
          categoryColor = 'danger';
          interpretation = 'Score ≥ 4: consider empiric antibiotics or rapid testing.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreLabel: 'Centor',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 14. Alvarado
    {
      id: 'alvarado',
      name: 'Alvarado score (Appendicitis)',
      category: 'surgery',
      description: 'Probability of acute appendicitis',
      fields: [
        boolField('migratory', 'Migratory RIF pain'),
        boolField('anorexia', 'Anorexia'),
        boolField('nausea', 'Nausea or vomiting'),
        boolField('tenderness', 'RLQ tenderness', { points: 2 }),
        boolField('rebound', 'Rebound tenderness'),
        boolField('fever', 'Elevated temperature > 37.3 °C'),
        boolField('leukocytosis', 'Leukocytosis (> 10 × 10⁹/L)', { points: 2 }),
        boolField('leftShift', 'Left shift (neutrophilia)'),
      ],
      compute: function (v) {
        var score = 0;
        if (v.migratory) score += 1;
        if (v.anorexia) score += 1;
        if (v.nausea) score += 1;
        if (v.tenderness) score += 2;
        if (v.rebound) score += 1;
        if (v.fever) score += 1;
        if (v.leukocytosis) score += 2;
        if (v.leftShift) score += 1;

        var categoryLabel, categoryColor, interpretation;
        if (score <= 4) {
          categoryLabel = 'Unlikely';
          categoryColor = 'success';
          interpretation = 'Alvarado 1–4: appendicitis unlikely. Discharge with safety-netting.';
        } else if (score <= 6) {
          categoryLabel = 'Possible';
          categoryColor = 'warning';
          interpretation = 'Alvarado 5–6: appendicitis possible. Consider imaging.';
        } else if (score <= 8) {
          categoryLabel = 'Probable';
          categoryColor = 'danger';
          interpretation = 'Alvarado 7–8: appendicitis probable. Surgical review recommended.';
        } else {
          categoryLabel = 'Very probable';
          categoryColor = 'danger';
          interpretation = 'Alvarado 9–10: appendicitis very probable. Prepare for surgery.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/10',
          scoreLabel: 'Alvarado',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },

    // 15. ABCD2
    {
      id: 'abcd2',
      name: 'ABCD² (TIA stroke risk)',
      category: 'neurology',
      description: 'Stroke risk after transient ischaemic attack',
      fields: [
        boolField('age', 'Age ≥ 60 years'),
        boolField('bp', 'Systolic BP ≥ 140 or diastolic BP ≥ 90 at first assessment'),
        selectField(
          'clinical',
          'Clinical features',
          [
            { value: '0', label: 'Other symptoms', points: 0 },
            { value: '1', label: 'Speech disturbance without weakness', points: 1 },
            { value: '2', label: 'Unilateral weakness', points: 2 },
          ],
          { defaultValue: '0' }
        ),
        selectField(
          'duration',
          'Duration of symptoms',
          [
            { value: '0', label: '< 10 minutes', points: 0 },
            { value: '1', label: '10–59 minutes', points: 1 },
            { value: '2', label: '≥ 60 minutes', points: 2 },
          ],
          { defaultValue: '0' }
        ),
        boolField('diabetes', 'Diabetes mellitus'),
      ],
      compute: function (v) {
        var score =
          (v.age ? 1 : 0) +
          (v.bp ? 1 : 0) +
          (parseInt(v.clinical, 10) || 0) +
          (parseInt(v.duration, 10) || 0) +
          (v.diabetes ? 1 : 0);

        var categoryLabel, categoryColor, interpretation;
        if (score <= 3) {
          categoryLabel = 'Low risk';
          categoryColor = 'success';
          interpretation = 'ABCD² 0–3: low 2-day stroke risk (~1%).';
        } else if (score <= 5) {
          categoryLabel = 'Moderate risk';
          categoryColor = 'warning';
          interpretation = 'ABCD² 4–5: moderate risk (~4% at 2 days). Urgent TIA clinic assessment.';
        } else {
          categoryLabel = 'High risk';
          categoryColor = 'danger';
          interpretation = 'ABCD² 6–7: high risk (~8% at 2 days). Emergency assessment recommended.';
        }

        return {
          valid: true,
          score: score,
          scoreDisplay: String(score),
          scoreUnit: '/7',
          scoreLabel: 'ABCD²',
          categoryLabel: categoryLabel,
          categoryColor: categoryColor,
          interpretation: interpretation,
        };
      },
    },
  ];

  // ---------- Public API ----------

  function list() {
    return CALCULATORS.slice();
  }

  function get(id) {
    for (var i = 0; i < CALCULATORS.length; i++) {
      if (CALCULATORS[i].id === id) return CALCULATORS[i];
    }
    return null;
  }

  function compute(id, values) {
    var c = get(id);
    if (!c) throw new Error('Unknown calculator: ' + id);
    return c.compute(values || {});
  }

  function listCategories() {
    return CATEGORIES.slice();
  }

  var api = {
    list: list,
    get: get,
    compute: compute,
    listCategories: listCategories,
    CATEGORIES: CATEGORIES,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.MedPrep = root.MedPrep || {};
    root.MedPrep.calculators = api;
  }
})(typeof window !== 'undefined' ? window : global);
