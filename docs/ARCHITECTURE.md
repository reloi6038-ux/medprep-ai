# MedPrep AI — Architecture

## 1. Overview

MedPrep AI is a full-stack web application:

- **Backend:** Node.js + Express.js serving both the REST API and the static frontend files.
- **Database:** MongoDB Atlas, accessed via Mongoose.
- **AI:** Google Gemini API, called **only from the backend** (the API key is never exposed to the browser).
- **Frontend:** Static HTML5, CSS3, and vanilla JavaScript. Installable PWA with offline support.
- **No accounts:** User progress is stored in the browser using `localStorage` and `IndexedDB`.

## 2. Backend layers

| Layer       | Folder         | Responsibility                                                         |
| ----------- | -------------- | ---------------------------------------------------------------------- |
| Routes      | `routes/`      | Map HTTP verbs + paths to controllers                                  |
| Controllers | `controllers/` | Validate request, call services, shape the response                    |
| Services    | `services/`    | Business logic: Gemini calls, scoring, validation, duplicate detection |
| Models      | `models/`      | Mongoose schemas and indexes                                           |
| Middleware  | `middleware/`  | Helmet, CORS, rate limiting, body validation, error handling           |
| Utils       | `utils/`       | Small helpers (logger, formatters, constants)                          |
| Config      | `config/`      | Environment loading, DB connection                                     |

Controllers must stay thin. All reusable logic lives in `services/`.

## 3. Frontend layers

| Folder                            | Contents                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `public/`                         | `index.html`, `manifest.json`, `service-worker.js`, offline fallback page     |
| `public/css/`                     | Stylesheets (design tokens, components, pages, dark/light themes)             |
| `public/js/`                      | Vanilla JS modules: API client, quiz engine, timer, storage, PWA registration |
| `public/images/`, `public/icons/` | Static images and PWA icons                                                   |
| `public/assets/`                  | Fonts, JSON, downloadable offline banks                                       |
| `public/pages/`                   | Additional HTML pages (practice, exam, results, revision, assistant)          |

## 4. Data flow (generate quiz example)

1. Browser sends `POST /api/questions/generate` with `{ subject, topic, difficulty, count, mode }`.
2. `middleware/rateLimiter` + `middleware/validateRequest` check the request.
3. `controllers/questionController` calls `services/geminiService.generateQuestions(...)`.
4. `geminiService` builds a strict JSON prompt, calls Gemini with a timeout, and returns raw text.
5. `services/questionValidator` parses JSON, checks schema (4 options, 1 correct answer, explanation
   present), rejects malformed items, and retries if needed.
6. `services/duplicateDetector` checks for near-duplicate questions in MongoDB.
7. Valid questions are saved to `models/Question` (or cached) and returned as JSON.

## 5. Offline strategy

- Service Worker caches the app shell (`index.html`, CSS, JS, icons) and the offline fallback page.
- Downloaded question banks and in-progress exams are stored in `IndexedDB`.
- The timer stores its **target end timestamp** (not a counter) so it survives page refreshes and
  offline interruptions.
- When the browser is offline, the UI clearly shows an "Offline" badge. Gemini features are disabled
  and clearly labelled as requiring internet.

## 6. Security principles

- Gemini API key and MongoDB URI live only in `.env` on the server.
- `helmet`, `cors`, `express-rate-limit`, input validation, and request size limits are enabled.
- The browser never computes final scores — the server recomputes scores where applicable.
- Error responses never leak stack traces or secrets in production.

## 7. Deployment (Render)

- Render runs `npm start` which launches `server.js`.
- Environment variables are configured in the Render dashboard.
- MongoDB Atlas network access is opened to Render's outbound IPs (or `0.0.0.0/0` with a strong
  password and a dedicated database user).
- A `/health` endpoint is provided for Render health checks.
