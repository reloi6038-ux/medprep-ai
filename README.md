# MedPrep AI

**Learn. Practise. Test. Excel.**

A free, open-source, AI-powered medical and surgical exam preparation platform. No sign-up. No tracking. Just open it and start learning.

🌐 **Live:** [medprep-ai.onrender.com](https://medprep-ai.onrender.com/)

---

## What it does

MedPrep AI helps medical students, healthcare students, graduates, and professionals prepare for medical and surgical examinations. It generates examination-standard multiple-choice questions with Google Gemini AI, runs timed exam simulations, and works **online and offline** as an installable Progressive Web App.

**Core features:**

- 🤖 **AI-generated MCQs** — four options, one correct answer, detailed explanations covering every distractor
- ⏱️ **Timed exam simulations** — countdown timer with auto-submit on expiry, warning states at 5 min and 1 min
- 🎯 **Practice mode** — answer at your own pace with instant feedback
- 📚 **Flashcards** — 3D flip animation, keyboard navigation, browse and study modes
- 📝 **Revision notes** — structured markdown summaries with key points and related topics
- 💬 **AI Revision Assistant** — ask any medical question, get a structured answer
- 🔁 **Mistake review** — revisit every wrong answer across all sessions
- 📊 **Results dashboard** — score ring, per-topic performance bars, question-by-question review
- 📴 **Offline mode** — download subject bundles, take quizzes without internet, sync when back online
- 🎨 **Premium UI** — dark/light modes, responsive design, subtle animations
- 🔐 **No accounts** — progress stored locally; anonymous ID for cross-session history

**Coverage:** 51 subjects across 4 disciplines — Basic Medical Sciences, Clinical Medicine, Surgical Sciences, and Other Medical Disciplines.

---

## Tech stack

| Layer      | Technology                                      |
| ---------- | ----------------------------------------------- |
| Backend    | Node.js, Express.js, Mongoose                   |
| Database   | MongoDB Atlas                                   |
| AI         | Google Gemini (`@google/genai`)                 |
| Frontend   | HTML5, CSS3, Vanilla JavaScript, Fetch API, PWA |
| Testing    | Jest, Supertest                                 |
| Deployment | Render                                          |

---

## Quick start

```bash
git clone https://github.com/your-username/medprep-ai.git
cd medprep-ai
npm install
cp .env.example .env
# Fill in MONGODB_URI and GEMINI_API_KEY
npm run seed
npm run dev
```
