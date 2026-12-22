# Contributing to MedPrep AI

Thank you for helping improve MedPrep AI! This project is free and open-source and depends on
contributions from medical students, doctors, and developers.

## Ways to contribute

- Submit medical or surgical MCQs (with options, correct answer, and explanation)
- Submit clinical cases and surgical scenarios
- Submit revision notes and flashcards
- Report errors in existing questions (with references)
- Fix bugs and improve the frontend or backend
- Improve documentation

## Content accuracy rules

1. Every question must have **four options** and **one correct answer**.
2. Every explanation must justify the correct answer **and** explain why each distractor is wrong.
3. Where possible, cite a recognised textbook, guideline, or examination resource.
4. Do **not** submit patient-identifiable information.
5. AI-generated content must be clearly marked and must not be presented as verified clinical advice.

## Development workflow

1. Fork the repository.
2. Create a branch: `git checkout -b feature/short-description`
3. Make your changes.
4. Run tests: `npm test`
5. Commit using clear messages: `feat: add cardiology MCQs`, `fix: timer auto-submit edge case`
6. Open a Pull Request and fill in the PR template.

## Code style

- 2-space indentation, semicolons, single quotes in JavaScript.
- Use Prettier and ESLint (configured in Phase 2).
- Backend: keep controllers thin — logic belongs in `services/`.
- Frontend: vanilla JS only. No frameworks.

## Reporting issues

Use the issue templates in `.github/ISSUE_TEMPLATE/`. For security issues, do not open a public issue —
contact the maintainers privately.

## Code of Conduct

By participating you agree to follow the [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
