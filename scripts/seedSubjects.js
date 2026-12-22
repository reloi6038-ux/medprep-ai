/**
 * scripts/seedSubjects.js
 * ---------------------------------------------------------------------------
 * Seeds the subject taxonomy from the project plan into MongoDB.
 * Idempotent: re-running updates existing subjects (by slug) without
 * creating duplicates.
 *
 * Usage:
 *   node scripts/seedSubjects.js
 *
 * Safe to run multiple times. Topics are seeded for a starter set of
 * subjects; the rest are populated as content is added (Phase 8+ auto-creates
 * topics for AI-generated questions).
 * ---------------------------------------------------------------------------
 */

const { connectDatabase, disconnectDatabase } = require('../config/db');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');

// ---------- Subject definitions ----------

const SUBJECTS = [
  // Basic Medical Sciences
  {
    name: 'Anatomy',
    slug: 'anatomy',
    category: 'basic-sciences',
    icon: 'bone',
    color: '#0E7490',
    order: 1,
  },
  {
    name: 'Physiology',
    slug: 'physiology',
    category: 'basic-sciences',
    icon: 'heart-pulse',
    color: '#0E7490',
    order: 2,
  },
  {
    name: 'Biochemistry',
    slug: 'biochemistry',
    category: 'basic-sciences',
    icon: 'flask',
    color: '#0E7490',
    order: 3,
  },
  {
    name: 'Pathology',
    slug: 'pathology',
    category: 'basic-sciences',
    icon: 'microscope',
    color: '#0E7490',
    order: 4,
  },
  {
    name: 'Pharmacology',
    slug: 'pharmacology',
    category: 'basic-sciences',
    icon: 'pill',
    color: '#0E7490',
    order: 5,
  },
  {
    name: 'Microbiology',
    slug: 'microbiology',
    category: 'basic-sciences',
    icon: 'bacteria',
    color: '#0E7490',
    order: 6,
  },
  {
    name: 'Parasitology',
    slug: 'parasitology',
    category: 'basic-sciences',
    icon: 'bug',
    color: '#0E7490',
    order: 7,
  },
  {
    name: 'Immunology',
    slug: 'immunology',
    category: 'basic-sciences',
    icon: 'shield',
    color: '#0E7490',
    order: 8,
  },
  {
    name: 'Genetics',
    slug: 'genetics',
    category: 'basic-sciences',
    icon: 'dna',
    color: '#0E7490',
    order: 9,
  },
  {
    name: 'Histology',
    slug: 'histology',
    category: 'basic-sciences',
    icon: 'layers',
    color: '#0E7490',
    order: 10,
  },
  {
    name: 'Embryology',
    slug: 'embryology',
    category: 'basic-sciences',
    icon: 'baby',
    color: '#0E7490',
    order: 11,
  },

  // Clinical Medicine
  {
    name: 'Internal Medicine',
    slug: 'internal-medicine',
    category: 'clinical-medicine',
    icon: 'stethoscope',
    color: '#059669',
    order: 1,
  },
  {
    name: 'Cardiology',
    slug: 'cardiology',
    category: 'clinical-medicine',
    icon: 'heart',
    color: '#059669',
    order: 2,
  },
  {
    name: 'Respiratory Medicine',
    slug: 'respiratory-medicine',
    category: 'clinical-medicine',
    icon: 'lungs',
    color: '#059669',
    order: 3,
  },
  {
    name: 'Gastroenterology',
    slug: 'gastroenterology',
    category: 'clinical-medicine',
    icon: 'stomach',
    color: '#059669',
    order: 4,
  },
  {
    name: 'Neurology',
    slug: 'neurology',
    category: 'clinical-medicine',
    icon: 'brain',
    color: '#059669',
    order: 5,
  },
  {
    name: 'Nephrology',
    slug: 'nephrology',
    category: 'clinical-medicine',
    icon: 'kidney',
    color: '#059669',
    order: 6,
  },
  {
    name: 'Endocrinology',
    slug: 'endocrinology',
    category: 'clinical-medicine',
    icon: 'droplet',
    color: '#059669',
    order: 7,
  },
  {
    name: 'Rheumatology',
    slug: 'rheumatology',
    category: 'clinical-medicine',
    icon: 'bone',
    color: '#059669',
    order: 8,
  },
  {
    name: 'Dermatology',
    slug: 'dermatology',
    category: 'clinical-medicine',
    icon: 'sparkles',
    color: '#059669',
    order: 9,
  },
  {
    name: 'Haematology',
    slug: 'haematology',
    category: 'clinical-medicine',
    icon: 'droplets',
    color: '#059669',
    order: 10,
  },
  {
    name: 'Oncology',
    slug: 'oncology',
    category: 'clinical-medicine',
    icon: 'ribbon',
    color: '#059669',
    order: 11,
  },
  {
    name: 'Infectious Diseases',
    slug: 'infectious-diseases',
    category: 'clinical-medicine',
    icon: 'virus',
    color: '#059669',
    order: 12,
  },
  {
    name: 'Psychiatry',
    slug: 'psychiatry',
    category: 'clinical-medicine',
    icon: 'brain',
    color: '#059669',
    order: 13,
  },
  {
    name: 'Geriatrics',
    slug: 'geriatrics',
    category: 'clinical-medicine',
    icon: 'users',
    color: '#059669',
    order: 14,
  },
  {
    name: 'Emergency Medicine',
    slug: 'emergency-medicine',
    category: 'clinical-medicine',
    icon: 'siren',
    color: '#059669',
    order: 15,
  },

  // Surgical Sciences
  {
    name: 'General Surgery',
    slug: 'general-surgery',
    category: 'surgical-sciences',
    icon: 'scissors',
    color: '#DC2626',
    order: 1,
  },
  {
    name: 'Orthopaedic Surgery',
    slug: 'orthopaedic-surgery',
    category: 'surgical-sciences',
    icon: 'bone',
    color: '#DC2626',
    order: 2,
  },
  {
    name: 'Neurosurgery',
    slug: 'neurosurgery',
    category: 'surgical-sciences',
    icon: 'brain',
    color: '#DC2626',
    order: 3,
  },
  {
    name: 'Cardiothoracic Surgery',
    slug: 'cardiothoracic-surgery',
    category: 'surgical-sciences',
    icon: 'heart',
    color: '#DC2626',
    order: 4,
  },
  {
    name: 'Urology',
    slug: 'urology',
    category: 'surgical-sciences',
    icon: 'droplet',
    color: '#DC2626',
    order: 5,
  },
  {
    name: 'Plastic and Reconstructive Surgery',
    slug: 'plastic-surgery',
    category: 'surgical-sciences',
    icon: 'sparkles',
    color: '#DC2626',
    order: 6,
  },
  {
    name: 'Paediatric Surgery',
    slug: 'paediatric-surgery',
    category: 'surgical-sciences',
    icon: 'baby',
    color: '#DC2626',
    order: 7,
  },
  {
    name: 'Vascular Surgery',
    slug: 'vascular-surgery',
    category: 'surgical-sciences',
    icon: 'git-branch',
    color: '#DC2626',
    order: 8,
  },
  {
    name: 'Obstetrics and Gynaecology',
    slug: 'obstetrics-gynaecology',
    category: 'surgical-sciences',
    icon: 'users',
    color: '#DC2626',
    order: 9,
  },
  {
    name: 'Ophthalmology',
    slug: 'ophthalmology',
    category: 'surgical-sciences',
    icon: 'eye',
    color: '#DC2626',
    order: 10,
  },
  {
    name: 'ENT',
    slug: 'ent',
    category: 'surgical-sciences',
    icon: 'ear',
    color: '#DC2626',
    order: 11,
  },
  {
    name: 'Anaesthesia',
    slug: 'anaesthesia',
    category: 'surgical-sciences',
    icon: 'syringe',
    color: '#DC2626',
    order: 12,
  },
  {
    name: 'Surgical Pathology',
    slug: 'surgical-pathology',
    category: 'surgical-sciences',
    icon: 'microscope',
    color: '#DC2626',
    order: 13,
  },

  // Other Medical Disciplines
  {
    name: 'Paediatrics',
    slug: 'paediatrics',
    category: 'other-disciplines',
    icon: 'baby',
    color: '#7C3AED',
    order: 1,
  },
  {
    name: 'Community Medicine',
    slug: 'community-medicine',
    category: 'other-disciplines',
    icon: 'users',
    color: '#7C3AED',
    order: 2,
  },
  {
    name: 'Public Health',
    slug: 'public-health',
    category: 'other-disciplines',
    icon: 'globe',
    color: '#7C3AED',
    order: 3,
  },
  {
    name: 'Family Medicine',
    slug: 'family-medicine',
    category: 'other-disciplines',
    icon: 'users',
    color: '#7C3AED',
    order: 4,
  },
  {
    name: 'Radiology',
    slug: 'radiology',
    category: 'other-disciplines',
    icon: 'scan',
    color: '#7C3AED',
    order: 5,
  },
  {
    name: 'Medical Imaging',
    slug: 'medical-imaging',
    category: 'other-disciplines',
    icon: 'image',
    color: '#7C3AED',
    order: 6,
  },
  {
    name: 'Forensic Medicine',
    slug: 'forensic-medicine',
    category: 'other-disciplines',
    icon: 'scale',
    color: '#7C3AED',
    order: 7,
  },
  {
    name: 'Rehabilitation Medicine',
    slug: 'rehabilitation-medicine',
    category: 'other-disciplines',
    icon: 'activity',
    color: '#7C3AED',
    order: 8,
  },
  {
    name: 'Nutrition',
    slug: 'nutrition',
    category: 'other-disciplines',
    icon: 'apple',
    color: '#7C3AED',
    order: 9,
  },
  {
    name: 'Medical Ethics',
    slug: 'medical-ethics',
    category: 'other-disciplines',
    icon: 'scale',
    color: '#7C3AED',
    order: 10,
  },
  {
    name: 'Epidemiology',
    slug: 'epidemiology',
    category: 'other-disciplines',
    icon: 'chart',
    color: '#7C3AED',
    order: 11,
  },
  {
    name: 'Evidence-Based Medicine',
    slug: 'evidence-based-medicine',
    category: 'other-disciplines',
    icon: 'book',
    color: '#7C3AED',
    order: 12,
  },
];

// ---------- Starter topics (a subset — expandable via admin / contributions) ----------

const TOPICS_BY_SUBJECT = {
  cardiology: [
    'Heart Failure',
    'Ischaemic Heart Disease',
    'Arrhythmias',
    'Valvular Heart Disease',
    'Hypertension',
    'Cardiomyopathies',
    'Pericardial Disease',
    'Infective Endocarditis',
  ],
  'respiratory-medicine': [
    'Asthma',
    'COPD',
    'Pneumonia',
    'Tuberculosis',
    'Pulmonary Embolism',
    'Pleural Disease',
    'Interstitial Lung Disease',
    'Lung Cancer',
  ],
  'general-surgery': [
    'Acute Abdomen',
    'Hernias',
    'Trauma',
    'Bowel Obstruction',
    'Appendicitis',
    'Thyroid Surgery',
    'Breast Surgery',
    'Hepatobiliary Surgery',
  ],
  anatomy: [
    'Upper Limb',
    'Lower Limb',
    'Thorax',
    'Abdomen',
    'Head and Neck',
    'Neuroanatomy',
    'Embryology Basics',
    'Histology Basics',
  ],
  'internal-medicine': [
    'Diabetes Mellitus',
    'Thyroid Disorders',
    'Anaemia',
    'Acute Kidney Injury',
    'Sepsis',
    'Fluid and Electrolytes',
  ],
  'obstetrics-gynaecology': [
    'Antenatal Care',
    'Labour and Delivery',
    'Postpartum Haemorrhage',
    'Pre-eclampsia',
    'Gynaecological Oncology',
    'Family Planning',
  ],
  paediatrics: [
    'Neonatal Medicine',
    'Growth and Development',
    'Paediatric Infections',
    'Immunisation',
    'Malnutrition',
    'Paediatric Emergencies',
  ],
  pharmacology: [
    'Pharmacokinetics',
    'Pharmacodynamics',
    'Antibiotics',
    'Cardiovascular Drugs',
    'CNS Drugs',
    'Adverse Drug Reactions',
  ],
  pathology: [
    'Cell Injury',
    'Inflammation',
    'Neoplasia',
    'Haematopathology',
    'Cardiovascular Pathology',
    'Renal Pathology',
  ],
};

// ---------- Helper: slugify ----------

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// ---------- Seed logic ----------

async function seed() {
  await connectDatabase();

  console.log('[seed] Upserting subjects…');
  let created = 0;
  let updated = 0;

  for (const s of SUBJECTS) {
    const result = await Subject.updateOne({ slug: s.slug }, { $set: s }, { upsert: true });
    if (result.upsertedCount > 0) created += 1;
    else updated += 1;
  }
  console.log(`[seed] Subjects — created: ${created}, updated: ${updated}`);

  console.log('[seed] Upserting starter topics…');
  let topicsCreated = 0;
  let topicsUpdated = 0;

  for (const [subjectSlug, topicNames] of Object.entries(TOPICS_BY_SUBJECT)) {
    const subject = await Subject.findOne({ slug: subjectSlug });
    if (!subject) {
      console.warn(`[seed] Subject not found: ${subjectSlug} — skipping its topics`);
      continue;
    }

    for (let i = 0; i < topicNames.length; i += 1) {
      const name = topicNames[i];
      const slug = slugify(name);
      const result = await Topic.updateOne(
        { subject: subject._id, slug },
        {
          $set: {
            name,
            slug,
            subject: subject._id,
            order: i + 1,
            isActive: true,
          },
        },
        { upsert: true }
      );
      if (result.upsertedCount > 0) topicsCreated += 1;
      else topicsUpdated += 1;
    }
  }

  console.log(`[seed] Topics — created: ${topicsCreated}, updated: ${topicsUpdated}`);

  const totalSubjects = await Subject.countDocuments();
  const totalTopics = await Topic.countDocuments();
  console.log(`[seed] Done. Database now has ${totalSubjects} subjects and ${totalTopics} topics.`);

  await disconnectDatabase();
  process.exit(0);
}

seed().catch((err) => {
  console.error('[seed] Fatal error:', err.message);
  disconnectDatabase().finally(() => process.exit(1));
});
