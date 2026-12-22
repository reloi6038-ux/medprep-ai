# MedPrep AI

**Learn. Practise. Test. Excel.**

MedPrep AI is a **free, open-source, AI-powered medical and surgical examination preparation platform**.
It generates examination-standard multiple-choice questions with Google Gemini AI, runs timed
examination simulations, and works **online and offline** as an installable Progressive Web App (PWA).

> ⚠️ **Educational use only.** MedPrep AI is a revision tool. It is **not** a clinical decision-support
> system and does **not** provide medical advice. Always verify content against current textbooks,
> recognised examination resources, and applicable clinical guidelines.

---

## Status

| Area                                                                          | Status      |
| ----------------------------------------------------------------------------- | ----------- |
| Phase 1 — Planning, architecture, initial setup                               | ✅ Complete |
| Phase 2 — Backend initialization & dependencies                               | ⏳ Next     |
| Phases 3–15 — Backend (Express, MongoDB, models, APIs, Gemini, engine, tests) | 🔜 Planned  |
| Phases 16–25 — Frontend (HTML/CSS/JS, PWA, offline, integration)              | 🔜 Planned  |
| Phases 26–29 — Testing, open-source release, Render deployment                | 🔜 Planned  |

See [`docs/PHASES.md`](docs/PHASES.md) for the full 29-phase checklist.

---

## Technology Stack

| Layer      | Technology                                      |
| ---------- | ----------------------------------------------- |
| Backend    | Node.js, Express.js, Mongoose                   |
| Database   | MongoDB Atlas                                   |
| AI         | Google Gemini API                               |
| Frontend   | HTML5, CSS3, Vanilla JavaScript, Fetch API, PWA |
| Testing    | Jest, Supertest                                 |
| Deployment | Render                                          |

No React, Next.js, Vue, Angular, or EJS. The Express server serves the HTML, CSS, JS, images,
`manifest.json`, and `service-worker.js` directly.

---

## Key Features (target)

- AI-generated medical & surgical MCQs with detailed explanations
- Timed examination simulations with auto-submit
- Practice mode, exam mode, quick quiz, clinical cases, surgical practice
- Flashcards, AI revision assistant, topic revision notes, daily challenge
- Mistake review and performance dashboard
- **No registration or sign-in required** — progress stored locally (localStorage + IndexedDB)
- Installable PWA with offline quizzes and timers
- Dark and light modes

---

## Quick Start (after Phase 2 is complete)

```bash
# 1. Clone and install
git clone https://github.com/<your-username>/medprep-ai.git
cd medprep-ai
npm install

# 2. Configure environment
copy .env.example .env
# Then edit .env and fill in MONGODB_URI and GEMINI_API_KEY

# 3. Run in development
npm run dev
# Open http://localhost:3000
```

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design and request flow
- [`docs/PHASES.md`](docs/PHASES.md) — development roadmap
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to contribute
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — community guidelines

---

## Contributing

Contributions of medical MCQs, surgical MCQs, clinical cases, revision notes, flashcards, and
corrections are welcome. Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) first.

---

## License

[MIT](LICENSE) © 2025 MedPrep AI Contributors
