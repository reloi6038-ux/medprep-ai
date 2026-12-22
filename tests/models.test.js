/**
 * tests/models.test.js
 * ---------------------------------------------------------------------------
 * Schema-level tests. Uses async validate() — no database connection is
 * needed, so the suite runs in under a second.
 * ---------------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const Question = require('../models/Question');
const ClinicalCase = require('../models/ClinicalCase');
const RevisionNote = require('../models/RevisionNote');
const Flashcard = require('../models/Flashcard');
const ExamConfig = require('../models/ExamConfig');
const AIGeneration = require('../models/AIGeneration');
const Contribution = require('../models/Contribution');

const fakeId = () => new mongoose.Types.ObjectId();

// Helper: resolve with the ValidationError (or null if valid)
async function getValidationError(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

async function expectValid(doc) {
  const err = await getValidationError(doc);
  expect(err).toBeNull();
}

describe('Phase 5 — model schemas', () => {
  describe('Subject', () => {
    test('valid subject passes validation', async () => {
      await expectValid(
        new Subject({
          name: 'Cardiology',
          slug: 'cardiology',
          category: 'clinical-medicine',
        })
      );
    });

    test('rejects invalid category', async () => {
      const err = await getValidationError(
        new Subject({
          name: 'Cardiology',
          slug: 'cardiology',
          category: 'not-a-category',
        })
      );
      expect(err).toBeDefined();
      expect(err.errors.category).toBeDefined();
    });

    test('rejects missing required fields', async () => {
      const err = await getValidationError(new Subject({}));
      expect(err).toBeDefined();
      expect(err.errors.name).toBeDefined();
      expect(err.errors.slug).toBeDefined();
      expect(err.errors.category).toBeDefined();
    });

    test('exposes CATEGORIES static', () => {
      expect(Subject.CATEGORIES).toContain('basic-sciences');
      expect(Subject.CATEGORIES).toContain('clinical-medicine');
      expect(Subject.CATEGORIES).toContain('surgical-sciences');
      expect(Subject.CATEGORIES).toContain('other-disciplines');
    });
  });

  describe('Topic', () => {
    test('valid topic passes validation', async () => {
      await expectValid(
        new Topic({ name: 'Heart Failure', slug: 'heart-failure', subject: fakeId() })
      );
    });

    test('rejects missing subject', async () => {
      const err = await getValidationError(
        new Topic({ name: 'Heart Failure', slug: 'heart-failure' })
      );
      expect(err).toBeDefined();
      expect(err.errors.subject).toBeDefined();
    });
  });

  describe('Question', () => {
    const validQuestion = () => ({
      stem: 'What is the most common cause of heart failure in a 70-year-old?',
      options: [
        { label: 'A', text: 'Ischaemic heart disease' },
        { label: 'B', text: 'Valvular disease' },
        { label: 'C', text: 'Hypertension' },
        { label: 'D', text: 'Cardiomyopathy' },
      ],
      correctOption: 'A',
      explanation:
        'Ischaemic heart disease is the leading cause of heart failure in elderly patients.',
      subject: fakeId(),
      topic: fakeId(),
    });

    test('valid question passes validation', async () => {
      await expectValid(new Question(validQuestion()));
    });

    test('rejects fewer than 4 options', async () => {
      const err = await getValidationError(
        new Question({
          ...validQuestion(),
          options: [
            { label: 'A', text: 'Option A' },
            { label: 'B', text: 'Option B' },
          ],
        })
      );
      expect(err).toBeDefined();
      expect(err.errors.options).toBeDefined();
    });

    test('rejects duplicate option labels', async () => {
      const err = await getValidationError(
        new Question({
          ...validQuestion(),
          options: [
            { label: 'A', text: 'Option A' },
            { label: 'A', text: 'Option B' },
            { label: 'C', text: 'Option C' },
            { label: 'D', text: 'Option D' },
          ],
        })
      );
      expect(err).toBeDefined();
      expect(err.message).toMatch(/unique labels/);
    });

    test('rejects missing explanation', async () => {
      const err = await getValidationError(
        new Question({ ...validQuestion(), explanation: undefined })
      );
      expect(err).toBeDefined();
      expect(err.errors.explanation).toBeDefined();
    });

    test('rejects invalid correctOption', async () => {
      const err = await getValidationError(
        new Question({ ...validQuestion(), correctOption: 'E' })
      );
      expect(err).toBeDefined();
      expect(err.errors.correctOption).toBeDefined();
    });

    test('rejects invalid difficulty', async () => {
      const err = await getValidationError(
        new Question({ ...validQuestion(), difficulty: 'impossible' })
      );
      expect(err).toBeDefined();
      expect(err.errors.difficulty).toBeDefined();
    });

    test('exposes OPTION_LABELS, DIFFICULTIES, QUESTION_TYPES statics', () => {
      expect(Question.OPTION_LABELS).toEqual(['A', 'B', 'C', 'D']);
      expect(Question.DIFFICULTIES).toEqual(['beginner', 'intermediate', 'advanced']);
      expect(Question.QUESTION_TYPES).toContain('mcq');
      expect(Question.QUESTION_TYPES).toContain('clinical-case');
    });
  });

  describe('ClinicalCase', () => {
    test('valid case passes validation', async () => {
      await expectValid(
        new ClinicalCase({
          title: 'Chest pain in a 60-year-old',
          vignette: 'A 60-year-old man presents with central chest pain…',
          subject: fakeId(),
        })
      );
    });
  });

  describe('RevisionNote', () => {
    test('valid note passes validation', async () => {
      await expectValid(
        new RevisionNote({
          title: 'Heart Failure Overview',
          slug: 'heart-failure-overview',
          subject: fakeId(),
          content: 'Heart failure is a clinical syndrome…',
        })
      );
    });
  });

  describe('Flashcard', () => {
    test('valid flashcard passes validation', async () => {
      await expectValid(
        new Flashcard({
          front: 'What is the most common cause of HF in the elderly?',
          back: 'Ischaemic heart disease.',
          subject: fakeId(),
        })
      );
    });
  });

  describe('ExamConfig', () => {
    test('valid config passes validation', async () => {
      await expectValid(
        new ExamConfig({
          name: 'Cardiology 50 Qs',
          slug: 'cardiology-50',
          subject: fakeId(),
          questionCount: 50,
          durationMinutes: 60,
        })
      );
    });

    test('rejects questionCount outside 1-300', async () => {
      const err = await getValidationError(
        new ExamConfig({
          name: 'Bad',
          slug: 'bad',
          subject: fakeId(),
          questionCount: 500,
          durationMinutes: 60,
        })
      );
      expect(err).toBeDefined();
      expect(err.errors.questionCount).toBeDefined();
    });
  });

  describe('AIGeneration', () => {
    test('valid generation record passes validation', async () => {
      await expectValid(
        new AIGeneration({
          model: 'gemini-2.5-flash',
          status: 'success',
          tokensUsed: { prompt: 100, completion: 200, total: 300 },
        })
      );
    });
  });

  describe('Contribution', () => {
    test('valid contribution passes validation', async () => {
      await expectValid(
        new Contribution({
          type: 'question',
          payload: { stem: 'Test question' },
        })
      );
    });

    test('rejects invalid type', async () => {
      const err = await getValidationError(new Contribution({ type: 'nonsense', payload: {} }));
      expect(err).toBeDefined();
      expect(err.errors.type).toBeDefined();
    });
  });
});
