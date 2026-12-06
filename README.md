# StudyLoop

StudyLoop connects how a student studies with what they score, while making room for class schedules, attendance tracking, and upcoming academic deadlines.

## Requirements

- Node.js 20.19+ or 22.12+
- npm 10+
- Docker Desktop or a local MongoDB server for accounts and manual backups (the API can start while MongoDB is offline)

## Start the web app and API

```powershell
Copy-Item .env.example .env
npm run install:all
npm run db:start
npm run dev
```

- Web app: open the Local URL printed by Vite (it selects an available port)
- API health: http://127.0.0.1:4000/api/health

The repo uses a monorepo folder structure with independent npm installs for each app/package. This avoids Windows workspace symlink requirements while keeping shared Zod schemas in one package.

For a single-origin production deployment, build the web app and start the Express API: `npm run install:all`, `npm run build`, then `npm --prefix apps/api start` with `NODE_ENV=production`. The API serves the built web app and `/api` together; the production build must exist before it starts. It binds to `0.0.0.0` (or `API_HOST`) and prefers the host-provided `PORT`. Production student/account routes stay disabled unless `ENABLE_STUDENT_ACCOUNTS=true`; enabling them fails at startup unless `API_HOST` is reachable, `WEB_ORIGIN` is a single HTTPS origin, `MONGODB_URI` points to TLS-enabled non-local MongoDB, and Resend's API key and sender address are configured. Set `TRUST_PROXY_HOPS` to the proxy count verified for your host so request limits see real client addresses. The global API write guard also rejects missing or unapproved browser `Origin` headers. These checks are a deployment foundation, not a production approval: the broader checklist still applies, and Coach AI endpoints intentionally remain development-only.

`compose.yaml` starts a local MongoDB container bound to `127.0.0.1:27017` with a persistent Docker volume. Start it once after Docker is available; you do not need to start it again every time you open the website while the container is still running. Docker is commonly stopped on computer restart, so run `npm run db:start` again if needed. `npm run db:stop` stops it without deleting the database. If Docker Desktop is not installed, install and run a local MongoDB Community Server and keep the URI in `.env` loopback-only. The web app itself can run without MongoDB; accounts, backups, and sections cannot.

The web app includes browser-local setup, subjects, focus sessions, private marks, personal insights, and a transparent rule-based 7- or 14-day plan. Focus sessions default to Pomodoro and can use a standard elapsed timer instead; choose a 0–4 break limit, end a break early, or pause and resume its remaining time. Breaks are excluded from focus totals and the session summary shows how many were used. Session tasks can move into a general To-do list. Insights find a most-loved two-hour window after three ratings; users can opt in to one browser reminder during that window when StudyLoop is open but inactive. The Coach page (`/coach`) imports and reviews weekly timetables and records availability and commitments. The Attendance page (`/attendance`) supports manual per-class review, portal attendance baselines, cautious low/high estimates, safe-bunk and recovery guidance for college profiles, personal quiz/test/assignment dates, and a private daily study check-in. Choose School in the study profile to keep class attendance tracking without college targets. The Import records page (`/import`) reads batches of CSV, TSV, JSON, and TXT locally, suggests marks, attendance baselines, or a possible account name, and lets the student review subject matches before saving. Image/PDF timetable reading remains on the Coach page and is sent to the configured AI provider only after opting in there. It does not collect location. Local study plans avoid scheduled classes and fixed commitments, make room for dated assessments, and use attendance risk when a college baseline is available. Data stays in this browser unless you manually back it up to MongoDB; coach conversations are not included in server backups.

CSV and plain-text timetables are parsed in the browser. PDF and image timetables, Coach questions, and AI plans can use Gemini or OpenAI. To use Gemini, set `LLM_PROVIDER=gemini`, `LLM_MODEL` (a model enabled for your key), `GEMINI_API_KEY`, and optionally `GEMINI_API_KEY_FALLBACK` in the project `.env`, then restart the API. The fallback key is tried for authentication, quota, or provider availability failures. For OpenAI, set `LLM_PROVIDER=openai`, `LLM_MODEL`, and `LLM_API_KEY`. Keys stay server-side. Each AI action requires the in-app data-sharing checkbox; the selected timetable, question, and availability are sent to the configured provider. Gemini Coach chat requires a verified login and stores its conversation ID on that account; Google stores the linked conversation itself. Clearing chat starts a new chain but does not delete the old provider-side data. Upcoming assessment titles/dates and aggregate attendance ranges, targets, and recovery guidance are sent only when the separate study-context checkbox is also enabled. API use may incur charges under the configured account. OpenAI responses use `store: false`; provider data handling still applies. Requests are limited by size, output length, and local rate limits. Do not upload classmate-level data or sensitive documents.

Continue to use sample data only: accounts, friend streaks, sections, and the coach endpoint are local-development features, not ready for real student data or a friend pilot. See [production readiness](docs/PRODUCTION_READINESS.md) for the launch blockers.

New visitors start on a public welcome page that explains the study loop before account access. Its library of CSS 3D books follows scroll position around a descending spiral; reduced-motion settings leave the books in a still spiral. Visitors can continue to the sign-in/create-account page at `/login` or skip sign-in and explore the local demo.

The profile, sessions, subjects, marks, timetable, attendance records, assessment dates, daily check-ins, availability, plan, and general tasks are saved in browser storage separated by signed-in account. Logging in restores that account's saved server backup when one exists. From Account, students can explicitly enable automatic sync or keep backups manual; sync checks revisions for conflicts and polls while the app is open, so it does not run in the background. MongoDB stores the email, a salted scrypt password hash (never the original password), verification state, an opaque session-token hash, the Gemini thread ID, and any manually saved or opted-in synced study backup. Email verification and password recovery use Resend: configure `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` in `.env`. Until configured, accounts cannot verify, sign in, or receive recovery links. Backups go to the MongoDB specified by `MONGODB_URI` and can be restored or deleted from the account page. Account deletion can also erase this browser's local account copy; copies on other devices must be cleared there separately. The example URI points to this computer; keep it local for this prototype. Student account routes run in explicitly configured development mode or after a deliberately gated production setup, but this app is not ready for a public launch. The website does not track location; unconfirmed attendance stays uncertain for end-of-day review, including when a phone is forgotten. The Chrome extension blocks websites only; blocking installed desktop or phone apps needs a separate native app. Friend streak groups can be created by verified accounts when the server is enabled; they count completed account-timed sessions only and update when the page is refreshed. Android app blocking, push notifications, and shared class statistics are not implemented yet.

To use local accounts, start MongoDB on this computer using the URI in `.env`, then visit **Settings → Manage local account**. Account registration and backup/restore fail with a clear unavailable message while MongoDB is stopped. Signing out or deleting the account leaves the browser's local study data unchanged; deleting the account removes its server-side backup.

## Design skills

Selected Codex skills from [Charles' skills repository](https://github.com/LemonFace0309/charles-skills) are installed project-locally under `.agents/skills`. Use them selectively for screen design, UI refinement, interaction motion, and the pre-pilot audit. StudyLoop's privacy and product requirements remain the source of truth.

## Project structure

```text
apps/
  api/          Express API
  extension/    Optional Chrome Manifest V3 site-blocking extension
  web/          React + Vite app
packages/
  shared/       Shared Zod schemas
scripts/        Import and seed scripts
```

## Privacy baseline

- Never collect or store full URLs or page contents.
- Classmate marks must only enter through aggregate-only CSV processing; no names or roll numbers.
- Do not send classmate-level data to the AI provider.
- Consent, export, and account deletion are required before a friend pilot.

