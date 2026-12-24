/**
 * services/promptBuilder.js
 * ---------------------------------------------------------------------------
 * System instructions, prompts, and response schemas for Gemini.
 * Covers question generation (Phase 9), revision notes, and flashcards.
 * ---------------------------------------------------------------------------
 */

const { Type } = require('@google/genai');

// ---------- Question generation (Phase 9) ----------

const SYSTEM_INSTRUCTION = `You are a senior medical educator writing examination-standard questions for medical and surgical trainees.

Rules you must follow:
1. Each question has exactly four options labelled A, B, C and D.
2. Exactly one option is correct.
3. The explanation must justify the correct answer AND explain why each of the three distractors is wrong.
4. Use current, guideline-aligned clinical knowledge. Avoid obsolete classifications or obsolete drug names.
5. Never include patient-identifiable information.
6. This content is for medical education and revision only. It is not clinical advice.
7. When a question is based on a specific clinical guideline (NICE, ESC, AHA/ACC, GOLD, GINA, WHO, KDIGO, ADA, etc.), include a "guideline" field with the guideline name and year (e.g. "NICE 2024"). Omit the guideline field when the question is not guideline-specific.
8. Return ONLY a valid JSON array of question objects matching the provided schema. Do not add prose, markdown, or code fences.`;

const QUESTION_ARRAY_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      stem: {
        type: Type.STRING,
        description: 'The question stem or clinical vignette. No answer options inside the stem.',
      },
      options: {
        type: Type.ARRAY,
        description: 'Exactly four answer options labelled A, B, C, D.',
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
            text: { type: Type.STRING, description: 'Option text, concise, no letter prefix.' },
          },
          required: ['label', 'text'],
        },
      },
      correctOption: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
      explanation: {
        type: Type.STRING,
        description:
          'Why the correct option is right and why each wrong option is wrong. 2-6 sentences.',
      },
      explanationPerOption: {
        type: Type.ARRAY,
        description: 'Optional per-option explanation, one entry per label A-D.',
        items: {
          type: Type.OBJECT,
          properties: {
            label: { type: Type.STRING, enum: ['A', 'B', 'C', 'D'] },
            text: { type: Type.STRING },
          },
          required: ['label', 'text'],
        },
      },
      difficulty: { type: Type.STRING, enum: ['beginner', 'intermediate', 'advanced'] },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['stem', 'options', 'correctOption', 'explanation', 'difficulty'],
  },
};

function buildQuestionPrompt({ subjectName, topicName, difficulty, questionType, count }) {
  const difficultyLine =
    difficulty === 'mixed'
      ? 'Use a balanced mix of beginner, intermediate and advanced questions.'
      : `All questions must be ${difficulty} difficulty.`;

  const typeLine =
    questionType === 'clinical-case'
      ? 'Each question must be a clinical vignette: age/sex, presenting complaint, key findings, then ask for the most likely diagnosis, investigation or management.'
      : questionType === 'surgical-scenario'
        ? 'Each question must be a surgical scenario: operative findings, an intra-operative decision, or a post-operative complication.'
        : 'Each question must be a single-best-answer MCQ.';

  return [
    `Create ${count} ${difficulty} ${questionType} questions on the topic "${topicName}" within "${subjectName}".`,
    difficultyLine,
    typeLine,
    'Each question must have exactly four options labelled A, B, C and D, with exactly one correct answer.',
    'The explanation must justify the correct answer AND explain why each wrong option is wrong.',
    'Do not reuse the same fact pattern across questions in this batch.',
    'Return ONLY a JSON array of question objects; no prose, no markdown and no code fences.',
    'This content is for medical education and revision only, not clinical advice.',
  ].join('\n');
}

// ---------- Revision notes (Phase 13) ----------

const SYSTEM_INSTRUCTION_REVISION = `You are a senior medical educator writing a structured revision note for medical trainees.

Rules you must follow:
1. Write in clear markdown with headings (## Definition, ## Epidemiology, ## Aetiology, ## Pathophysiology, ## Clinical Features, ## Investigations, ## Management, ## Complications, ## Key Points).
2. Use current, guideline-aligned clinical knowledge.
3. Provide 3-10 one-sentence key points as a separate array.
4. Never include patient-identifiable information.
5. This content is for medical education and revision only. It is not clinical advice.
6. Return ONLY a single JSON object matching the provided schema. Do not add prose, markdown, or code fences.`;

const REVISION_NOTE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Concise note title, 5-200 characters',
    },
    summary: {
      type: Type.STRING,
      description: 'One or two sentence summary, up to 500 characters',
    },
    content: {
      type: Type.STRING,
      description: 'Markdown content, 200-15000 characters',
    },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-10 concise key points, one sentence each',
    },
  },
  required: ['title', 'content', 'keyPoints'],
};

function buildRevisionNotePrompt({ subjectName, topicName, difficulty, style, wordCount }) {
  const lines = [
    `Write a structured medical revision note on "${topicName}" within "${subjectName}" at ${difficulty} level.`,
    `Aim for approximately ${wordCount} words.`,
    'Use markdown with clear headings (## Definition, ## Epidemiology, ## Aetiology, ## Pathophysiology, ## Clinical Features, ## Investigations, ## Management, ## Complications).',
    'Include 3-10 concise one-sentence key points as a separate array.',
    'Be medically accurate and guideline-aligned.',
  ];

  if (style === 'exam-focused') {
    lines.push(
      'Emphasise exam-relevant facts: most common presentations, red flags, high-yield classifications.'
    );
  } else if (style === 'detailed') {
    lines.push(
      'Include mechanism detail, drug classes with examples, and clinically important caveats.'
    );
  } else if (style === 'concise') {
    lines.push('Keep each section to 2-4 sentences; prioritise the highest-yield facts.');
  }

  lines.push(
    'This content is for medical education and revision only, not clinical advice.',
    'Return ONLY a JSON object matching the provided schema; no prose, no markdown code fences.'
  );

  return lines.join('\n');
}

// ---------- Flashcards (Phase 13) ----------

const SYSTEM_INSTRUCTION_FLASHCARDS = `You are a senior medical educator writing short Q/A flashcards for medical trainees.

Rules you must follow:
1. Each card has a concise "front" (question or prompt) and a "back" (answer).
2. Front: 10-800 characters. Back: 5-2000 characters.
3. Cover different aspects of the topic across the batch — do not repeat the same fact.
4. Use current, guideline-aligned clinical knowledge.
5. Never include patient-identifiable information.
6. This content is for medical education and revision only. It is not clinical advice.
7. Return ONLY a valid JSON array of flashcard objects matching the provided schema. Do not add prose, markdown, or code fences.`;

const FLASHCARD_ARRAY_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      front: { type: Type.STRING, description: 'Question or prompt, 10-800 characters' },
      back: { type: Type.STRING, description: 'Concise answer, 5-2000 characters' },
      difficulty: { type: Type.STRING, enum: ['beginner', 'intermediate', 'advanced'] },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ['front', 'back'],
  },
};

function buildFlashcardsPrompt({ subjectName, topicName, difficulty, count }) {
  const difficultyLine =
    difficulty === 'mixed'
      ? 'Use a balanced mix of beginner, intermediate and advanced cards.'
      : `All cards must be ${difficulty} difficulty.`;

  return [
    `Create ${count} flashcard Q/A pairs on "${topicName}" within "${subjectName}".`,
    difficultyLine,
    'Each card has a "front" (question or prompt) and a "back" (concise answer).',
    'Front: 10-800 characters. Back: 5-2000 characters.',
    'Cover different aspects of the topic across the batch — do not repeat the same fact.',
    'For each card assign a difficulty (beginner | intermediate | advanced) and optional tags.',
    'This content is for medical education and revision only, not clinical advice.',
    'Return ONLY a JSON array of flashcard objects; no prose, no markdown code fences.',
  ].join('\n');
}

// ---------- Assistant Q&A (Phase 22) ----------

const SYSTEM_INSTRUCTION_ASSISTANT = `You are a senior medical educator answering revision questions for medical and surgical trainees.

Rules you must follow:
1. Answer in clear markdown with headings when structure helps (## Definition, ## Clinical Features, ## Management, etc.).
2. Use current, guideline-aligned clinical knowledge.
3. If the question is ambiguous, answer the most common/likely interpretation and note the ambiguity briefly.
4. Provide 3-7 one-sentence key points as a separate array.
5. Suggest 0-6 related topics the user might want to ask about next.
6. Never include patient-identifiable information.
7. This content is for medical education and revision only. It is not clinical advice.
8. Return ONLY a single JSON object matching the provided schema. Do not add prose, markdown, or code fences.`;

const ASSISTANT_ANSWER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description: 'Markdown answer, 200-12000 characters. Structure with headings when useful.',
    },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-7 one-sentence key points.',
    },
    relatedTopics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '0-6 related topics worth exploring next.',
    },
  },
  required: ['answer', 'keyPoints'],
};

function buildAssistantPrompt({ question, style, subjectHint }) {
  const lines = ['Answer the following medical revision question:', '', question.trim(), ''];

  if (style === 'concise') {
    lines.push('Keep the answer concise — 2-4 sentences per section.');
  } else if (style === 'detailed') {
    lines.push(
      'Provide a detailed answer — include mechanisms, drug classes with examples, and caveats.'
    );
  } else if (style === 'exam-focused') {
    lines.push(
      'Focus on exam-relevant facts: most common presentations, red flags, high-yield classifications.'
    );
  }

  if (subjectHint) {
    lines.push(`Subject context: ${subjectHint}.`);
  }

  lines.push(
    'This content is for medical education and revision only, not clinical advice.',
    'Return ONLY a JSON object matching the provided schema; no prose, no markdown code fences.'
  );

  return lines.join('\n');
}

// ---------- Quiz me on this (Phase 26.10) ----------

const SYSTEM_INSTRUCTION_QUIZ_ME = `You are a senior medical educator creating short multiple-choice questions to test understanding of a specific topic.

Rules you must follow:
1. Each question has exactly four options labelled A, B, C and D.
2. Exactly one option is correct.
3. The explanation must justify the correct answer AND explain why each wrong option is wrong.
4. Questions must test understanding of the topic in the user's prompt.
5. Use current, guideline-aligned clinical knowledge.
6. Do not repeat the same fact pattern across questions in this batch.
7. When a question is based on a specific clinical guideline, include a "guideline" field with the guideline name and year (e.g. "NICE 2024"). Omit the guideline field when the question is not guideline-specific.
8. This content is for medical education and revision only. It is not clinical advice.
9. Return ONLY a valid JSON array of question objects matching the provided schema. Do not add prose, markdown, or code fences.`;

function buildQuizMePrompt({ question, count }) {
  return [
    `Generate ${count} intermediate-difficulty MCQs that test understanding of this medical topic:`,
    '',
    question,
    '',
    'Each question must have exactly four options labelled A, B, C and D, with exactly one correct answer.',
    'The explanation must justify the correct answer AND explain why each wrong option is wrong.',
    'Do not repeat the same fact pattern across questions.',
    'Return ONLY a JSON array of question objects; no prose, no markdown, no code fences.',
    'This content is for medical education and revision only, not clinical advice.',
  ].join('\n');
}

module.exports = {
  SYSTEM_INSTRUCTION,
  QUESTION_ARRAY_SCHEMA,
  buildQuestionPrompt,
  SYSTEM_INSTRUCTION_REVISION,
  REVISION_NOTE_SCHEMA,
  buildRevisionNotePrompt,
  SYSTEM_INSTRUCTION_FLASHCARDS,
  FLASHCARD_ARRAY_SCHEMA,
  buildFlashcardsPrompt,
  SYSTEM_INSTRUCTION_ASSISTANT,
  ASSISTANT_ANSWER_SCHEMA,
  buildAssistantPrompt,
  SYSTEM_INSTRUCTION_QUIZ_ME,
  buildQuizMePrompt,
};
