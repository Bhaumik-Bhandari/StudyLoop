# Autonomous StudyLoop Work Session

### 2026-12-05 — Extension refresh and session alerts

- Rebuilt the downloadable StudyLoop Focus v0.2.2 ZIP from `apps/extension`, verified its nine runtime files, and replaced the duplicate top-level extraction with the verified package contents.
- Added opt-in desktop alerts for focus/break milestones and an optional two-note soft chime with a preview button. The choices are saved with study preferences and included in the validated backup shape; sound and notifications remain off by default.
- Updated deployment notes to reflect the current production startup gate and concrete hosting, database, email, security, privacy, and sync blockers.
- Verification: lint passed; web tests 16/16; API tests 20/20; Vite/API/shared build passed. A secret-pattern scan found no matches in publishable source/config files (the ignored `.env` was not read).
- GitHub account connection resolves to `Bhaumik-Bhandari`; the connector shows no `StudyLoop` repository and does not expose repository creation. Browser access is unavailable in this chat, so creating the private remote repository and pushing are still blocked on an available repository-creation path.

### 2026-12-05 — Semester-aware timetable replacement

- Added persisted timetable term metadata (name and date range) so a weekly schedule is tied to an identifiable semester or school term. Attendance uses the same start/end dates.
- The timetable page now lets students edit/save the current term. Importing a replacement schedule names the term being replaced and confirms before overwriting its classes; existing study records are retained.
- Bumped the local study-data export schema to v5 while keeping v1–v4 exports valid for restore. The new term dates are validated so an end date cannot precede its start.
- Verification: Oxlint completed with no warnings/errors; shared and API syntax builds passed; Vite production build passed to a temporary output directory. No test suite or live browser/database flow was run in this increment.
- Follow-up reliability fix: account backup now includes the timetable term metadata and persists schema v5; MongoDB's schema-version enum accepts v5 while preserving older versions.
- Verification after the backup fix: Oxlint, shared/API builds, and the Vite production build passed. The Vite output was written outside the active app `dist` folder so any running local site was left untouched.
- Added regression tests for v5 term data validation and for a break timer retaining elapsed time/count through pause, resume, and session save. The web test command now includes Redux state tests.
- Extracted friend-streak calendar arithmetic and added tests for group-local midnight, Los Angeles daylight-saving transition, and year/leap-day streak continuity.
- Verification: API tests 20/20, web tests 9/9, Oxlint clean, API/shared builds pass. Friend streak date keys use the group's configured time zone instead of the server's local calendar.
- Updated the threat model and security notes to match current email verification/reset/session revocation behavior and identify the remaining 30-day session, local rate-limit, AI consent, and deployment risks accurately.
- Current production blockers remain hosting, managed persistent storage and tested backups, verified email delivery, live multi-device sync validation, deployment security/monitoring, minors/privacy review, and extension distribution/pairing. See `docs/PRODUCTION_READINESS.md`.

### 2026-12-05 — Friendly study-site names and storage review

- Allowed-site entry now accepts plain names (Google Docs, Classroom, Scholar, Meet, Moodle, Wikipedia, Khan Academy, Coursera, edX, Quizlet, Notion, GitHub, Stack Overflow, JSTOR, Teams, Microsoft 365, OneDrive, Zoom, and ChatGPT) as well as URLs/domains. Matching happens locally in the extension; it sends no choices to an AI provider.
- Added a clear message for unrecognized names and a guard against enabling allow-only mode with an empty study-site list. Packaged extension version 0.2.1 and verified the ZIP is served with HTTP 200.
- Runtime storage check: Docker CLI is unavailable and port 27017 has no local listener on this machine. The browser-local study app still runs; local account/backup/section features currently have no MongoDB service to connect to.
- Reviewed Vercel deployment boundary: this repo has no Vercel deployment config; local accounts are explicitly disabled outside development, and current frontend study data is browser localStorage. Vercel's function filesystem is not durable DB storage; a managed external database is required for shared persistent accounts/data.
- Verification: root lint and extension checks passed (3/3); Vite production build succeeded to a temporary directory.

### 2026-12-05 — Distraction app/site selection

- Added a selectable app-style checklist to the StudyLoop Focus extension popup for Instagram, TikTok, YouTube, Reddit, X, Facebook, Twitch, Discord, Netflix, and Pinterest, plus custom website domains.
- Saving the popup still requests Chrome permission for exactly the selected blocked sites. The choices take effect during screen sessions only; pause and paper mode remain unblocked.
- Updated Settings and the extension setup guide to explain where the selection lives and clarify that this extension blocks website versions, not installed Windows/Android apps. Native app blocking requires the Android app, which is not implemented here.
- Versioned the package as 0.2.0 to avoid overwriting the previous ZIP and generated a fresh downloadable archive.
- Verification: extension syntax/lint passed; sender/schema checks passed 3/3; Vite production build passed to a temporary folder and included the new extension ZIP.

### 2026-12-05 — Extension download, Settings cleanup, and timer polish

- Kept the extension reachable from Settings → Extension and the `/downloads/studyloop-focus-extension.zip` route. The existing archive contains all nine runtime files and the fixed manifest key; its derived Chrome ID matches the web bridge.
- Restyled Settings into Control, Profile, Data, and Extension category panels, added a horizontal filter treatment on small screens, and standardized dropdown arrows, hover, and focus states throughout the app.
- Added responsive custom session-length field styling. Home's existing custom duration updates the selected session length, and the live standard/Pomodoro timer reads that stored duration as its focus target.
- Audited every rendered form: all form submit handlers call `preventDefault()` directly or through their shared handler. No default form navigation was left unhandled.
- Verification: root lint passed (including the extension message tests); shared/API checks passed. Vite transformed all modules and built successfully to a unique temporary output folder. The default `npm run build` could not clear the existing `apps/web/dist` because Windows denied removal while it is in use. Extension ZIP regeneration also could not replace the existing archive for the same access-denied reason; the existing package was inspected and remains complete. No extension source changed during this increment.
- Distribution limit: the downloadable ZIP works with one-time Developer mode / Load unpacked setup in Chrome or Edge. A one-click store install requires publishing to the browser store. The current extension is paired with localhost StudyLoop origins; a hosted StudyLoop URL must be explicitly allowlisted in both extension origin checks before it can connect.

- **Start:** 2026-12-02 08:46 IST (2026-12-02 03:16 UTC)
- **Requested window:** about 6–7 hours; stop by 15:46 IST unless the user returns sooner.
- **Project state:** existing monorepo, no `.git` directory. Per the user's earlier instruction, do not initialize Git, create branches, or commit.
- **Safety scope:** local development data only. No location/Android work. No real external AI calls or paid services. Never read or print `.env` secrets.
- **Initial review:** README, package scripts, current project tree. No `docs/` directory or prior `PROGRESS.md` was present.
- **Checklist:**
  - [x] Baseline tests, lint, and build recorded.
  - [x] Architecture and threat model documented.
  - [x] Highest-risk local API response protections and account export/delete slice implemented; broader auth/AI hardening remains.
  - [x] Export/delete and consent/privacy boundaries reviewed; DB-backed deletion verification remains.
  - [x] Extension message sender/schema boundary hardened and unit-tested.
  - [ ] Attendance/plan reliability improvements completed.
  - [ ] Mobile/accessibility and quality pass completed.
  - [x] Final build, lint, tests, audit, and report completed.

## Log

### 2026-12-04 23:24 IST — Focus timer, Pomodoro, extension setup, reminders

- Confirmed the Chrome Focus extension was already included and connected through the existing extension bridge. Added an in-app setup page linked from Settings with local unpacked-install, extension-ID connection, permission, and privacy steps.
- Added Standard/Pomodoro selection on Home. Pomodoro supports 25- or 50-minute focus blocks with 5-, 10-, or 15-minute breaks; a circular ring counts down and switches phases. Pause/resume preserves phase time, and the suggested minutes exclude breaks.
- Added a most-loved focus-window insight based on the strongest mean rating in a two-hour local-time window, requiring three ratings. Added an opt-in notification setting that asks for browser permission only when clicked and sends at most one quiet reminder per day during that window after 30 minutes without app interaction or while the app is hidden. It does not interrupt a session; the page must remain open in a browser.
- Added study-data schema v4 for Pomodoro settings/session phase and reminder preferences, preserving older backup versions.
- Verification: web tests 8/8; API/schema tests 14/14; extension tests 3/3; root lint passed; shared/API builds passed; Vite production build passed to a temporary directory and the directory was removed. Web home, extension setup, session routes, and API health all returned HTTP 200. MongoDB remains disconnected.
- No extension was installed and no browser notification permission was requested during implementation. The browser UI automation surface was unavailable in this turn, so visual validation of the rendered focus screen was not completed.

### 2026-12-02 08:46 IST — Session start

- Read the complete supplied work-session brief and inspected the README, root package scripts, and source tree.
- Confirmed this folder is not a Git repository. The user's prior no-commit instruction governs; no branch or commit will be created.
- Baseline: web tests 6/6 pass; API tests 3/3 pass; root lint passes; shared/API syntax builds pass; Vite production build passes when sent to a temporary output directory in the authorized workspace. Do not overwrite the existing `apps/web/dist` during this session because it may be served by the running local site.
- Added `docs/ARCHITECTURE.md` and `docs/THREAT_MODEL.md` after tracing the API routes, local state, extension, backup, and deletion flows.
- Verification after documentation: web tests 6/6, API tests 3/3, and lint pass. Production build had passed at baseline; docs do not affect it.
- At 12:54 IST: highest priority is server-side export/delete and section cleanup; then headers and auth/AI hardening.

### 2026-12-02 13:55 IST — Account export/deletion and API headers

- Added authenticated server account export combining the user's current browser export in the UI, saved server backup, account metadata, and section metadata. It omits other members' IDs and password verifier fields.
- Account deletion now removes the user's section membership; if they created a non-empty section, it transfers ownership and rotates the invite code; empty sections are deleted. Cleanup is fail-closed if any section still references the account.
- Confirmed join codes use a 32-symbol alphabet, so byte-to-character modulo mapping has no bias; test covers all-byte mapping behavior.
- Added API response headers for MIME sniffing, framing, referrer leakage, browser device permissions, and resource policy. HSTS is conditional on production; these are API headers and do not configure the web document.
- Added `docs/SECURITY.md` and `docs/PRIVACY.md`; refreshed the threat model with implemented controls and remaining deployment limits.
- Tests: web 6/6 pass. API: export/cleanup/header tests added; first run exposed an incorrect expectation in the join-code test (the alphabet has 32 symbols), corrected before final verification. Lint and shared/API syntax builds pass. Full rerun still pending.
- Limitation: the project has no Mongo-backed route/integration test harness. Pure helper tests verify the export filter shaping and cleanup decisions, not a live database transaction. No production database was accessed.
- Next: final verification for this slice, then review extension sender validation and attendance/plan edge cases; run dependency audit if network access is available.

### 2026-12-02 14:20 IST — Extension boundary and dependency audit

- Extension now requires internal messages to come from its own extension ID, validates message type and bounded payload shapes, and accepts web-origin messages only from HTTP localhost/127.0.0.1 ports 5173–5199 (matching the dev app's fallback ports).
- Added automated tests for sender allowlist and session/settings message schemas plus a manual Chrome smoke checklist in `apps/extension/TESTING.md`.
- Verification: API 9/9, web 6/6, extension boundary 3/3; root lint passed. Root, API, and web `npm audit` reported zero vulnerabilities at audit time. Shared-package audit and final build rerun pending.
- The security boundary still relies on the localhost development model; a malicious local page on an allowed port can send messages. Hosted use needs a different extension pairing/auth design.
- Next: finish shared audit and full production build, then address any scoped attendance/plan edge cases and update final report.

### 2026-12-02 14:34 IST — Runtime check and bounded rate limits

- Started the local web/API processes after confirming both endpoints were down. Vite responds at `http://127.0.0.1:5173/` (200); API `/api/health` responds (200) and reports `database: disconnected`.
- Docker and `mongod` are not installed, and port 27017 is closed. Mongo-dependent login, backup, and sections cannot be started without installing/adding a database service; no software was installed. The API stays online and retries Mongo in the background.
- Replaced unbounded per-IP limiter maps in auth and AI routes with a shared bounded multi-window limiter (max 1,000 keys, stale cleanup, oldest-key eviction). Request thresholds remain the same: auth 10 per 15 minutes; coach 6 per 15 minutes and 24 per day.
- Tests: API 12/12; extension sender/schema tests 3/3; root lint passed; API syntax build passed. Web tests and a final web production build will be rerun before the report.
- Limitation: these rate limits remain process-local/IP-based and can be reset by a restart or bypassed across multiple API instances. A hosted service needs persistent per-account/IP limits.

### 2026-12-02 14:37 IST — Final verification and handoff

- Final verification: API tests 12/12, web tests 6/6, extension message tests 3/3; root lint passed; shared and API syntax builds passed; Vite production build passed to a temporary folder and that folder was removed. The served `apps/web/dist` was not overwritten.
- `npm audit` checked root, shared, API, and web lockfiles; all reported 0 known vulnerabilities at the time of the audit. No dependency versions were changed.
- Live endpoint check: web 200 at `127.0.0.1:5173`; API health 200 at `127.0.0.1:4000`, database disconnected. Both development processes are left running as requested.
- Updated README instructions to clarify MongoDB is only needed for account/backup/section features and persists in the Docker volume; this machine has neither Docker nor `mongod`, so those features remain unavailable until MongoDB is installed and started.
- Visual check: the live welcome page rendered correctly at the available desktop viewport and its accessibility tree exposed the expected headings and account/demo links. The in-app browser did not provide viewport resizing, so a 390px visual check was not completed; responsive CSS breakpoints are present but this is not equivalent to a phone-width review.
- Created `docs/FINAL_REPORT.md`. Remaining unchecked items: browser accessibility/mobile pass; attendance/plan feature changes beyond existing calculation tests; Mongo-backed integration tests; durable AI consent and production authentication/deployment hardening. Location-based attendance and Android remain intentionally unimplemented in this session.
- No Git repository, branch, or commit was created. No `.env` contents were read or printed, no real AI calls were made, and no production data was accessed.

### 2026-12-05 — Focus, coach, and attendance follow-up

- Changed fresh profile defaults to Pomodoro, calculated the default break at roughly one-sixth of the session target, added a second goal countdown, manual break control, and timer-derived study minutes on save.
- Added per-session tasks and a general To-do list. At session end unfinished tasks can be moved to To-do or the focus target can be extended by 10 minutes. General tasks are included in export/import.
- Site blocking now applies to paper sessions and refreshes the extension's existing-session alarm when the planned duration changes. Popup status and setup/consent copy now explain the new behavior.
- Added local name matching for common blocked sites, avoiding an AI/network call for ordinary site aliases.
- Added configurable Gemini support to the server AI route. The API key remains server-side; Coach data consent and separate optional study-context consent remain in place. Updated `.env.example` and README setup notes.
- Attendance estimates now use a subject dropdown and show one estimate card at a time.
- Added `docs/FUTURE_IDEAS.md`; it separates possible later work from implemented features.
- Verification: root lint and extension syntax checks pass; extension message/schema tests 3/3; API tests 15/15; web library tests 8/8; shared/API/web production build passes. Packaged the v0.2.2 extension ZIP. Local web page and ZIP return HTTP 200; API health returns HTTP 200 and reports MongoDB disconnected.
- Manual Chrome check remains: reload the unpacked v0.2.2 extension, approve host access, and try a blocked destination during both screen and paper sessions. This UI flow is not covered by automated checks.
- Gemini requests are implemented but were not sent: a real `GEMINI_API_KEY` must be supplied in the server `.env`, then the API restarted. No key was read, added, or exposed in browser code.

### 2026-12-05 — Profile, friend streaks, and deployment groundwork

- The avatar menu now shows current/best personal streaks and account links. Account details allow a profile name that friend-group members see instead of an email address.
- Added the Friends page and account-backed invite-only groups (2–5 members), with a daily goal, an everyone/80% group rule, member progress, and leave/copy-invite actions. Only completed server-timed sessions count; stats refresh when the page is opened/refreshed. Manual and extension-only sessions do not count.
- Friend groups and verified focus sessions are included in account export/deletion lifecycle. Server-timed sessions left open for 12 hours are closed on next start so an abandoned session cannot lock the account.
- Added email password reset with a short-lived single-use hashed token, password confirmation UI, and revocation of existing sessions. Verification and reset links can open on a fresh browser even if local study-data consent has not been accepted there.
- Production groundwork: a built React app can be served by Express on one origin; API host/port and verified proxy-hop count are configurable; production accounts require an explicit enable flag plus HTTPS origin, TLS-enabled non-local MongoDB, and Resend configuration. State-changing API calls require the configured Origin. Production headers include CSP, API responses are `no-store`, and liveness/readiness endpoints are available.
- Fixed server backup validation to accept study schema v4, matching the current shared schema.
- Remaining: no public host, managed database, verified email sender, backups, monitoring, durable multi-instance rate limits, automatic cross-device study sync, production account/session-management UX, minors/privacy legal review, native clients, or public extension distribution is configured. Keep student features disabled on public hosting until the release checklist is satisfied.
- Profile menu/account hardening: the avatar now surfaces the personal streak, best streak, profile, email-verification state, account details, importer, and friend streak link. Account details include current/other session counts and revoke-other-device control. Personal data still lives in browser storage unless manually backed up.
- Pomodoro follow-up: choose a 0–4 break cap (default two). Early break completion returns directly to the focus timer; pausing and resuming preserves remaining phase time; break usage appears during and at session end and is included in the saved study record.
- School profile: onboarding can store school/grade/board details. Attendance displays private class records and uncertainty ranges without the college percentage target, safe-bunk, or recovery calculations. The coach receives a null attendance minimum and is told not to infer one. Public/minor account and AI use still needs a reviewed age/guardian policy.
- Batch import: `/import` reads up to 20 CSV/TSV/JSON/TXT files locally, suggests destinations for marks, attendance baselines, or a possible account name, supports subject matching and preview, and asks before replacing an existing portal baseline. Invalid rows stay in the review list. Generic PDF/image marks extraction is not included; the Coach AI reader remains timetable-specific and opt-in.
- Mobile loading: moved the Home orb's R3F/Three scene into a second lazy-loaded component. WebGL chunks are no longer requested for reduced-motion, low-core, unsupported, or off-screen Home views.
- Bundle note: eligible 3D devices still load about 288 KB gzip of Three.js/Fiber chunks, above the earlier 150 KB total 3D budget. This remains a performance optimization item.
- Verification: Oxlint passed with no warnings. The frontend production bundle built successfully to a separate review output directory, and shared/API syntax checks passed. The regular output path under `D:\Coding\Projects\StudyLoop\apps\web\dist` returned Windows `EPERM` while clearing `dist/assets`; the separate output path succeeded. No test suite was run for this update.
- Verification this increment: `npm run build` passed and direct Oxlint passed. Automated suites and deployed/runtime integration checks were not run.

### 2026-12-05 — Account backup safety and durable throttling

- Replaced process-local account, friend-invite, and timed-focus limits with atomic MongoDB counters shared across instances. Request identifiers are HMAC-hashed; expired buckets use a TTL index. Database readiness waits for the unique rate-limit index.
- First sign-in now asks before uploading existing browser study data when the account has no server backup. The browser-local copy remains available after account switching.
- Manual account backup writes now require the timestamp last seen by that browser. Stale updates return a conflict instead of replacing a newer device backup.
- Verification: API tests 26/26, web tests 16/16, root lint passed (extension tests 3/3), and `npm run build:vercel` passed.
- Still incomplete: automatic cross-device sync and its conflict-resolution UI; MongoDB Atlas allowlist and live integration check; private GitHub repository; Vercel project and deployment. The original `D:\Coding\Projects\StudyLoop` path remained unwritable to this workspace, so changes are in the writable `_StudyLoopGit` checkout.

### 2026-12-06 — Opt-in study sync controls

- Added an Account page panel to turn automatic study sync on or off, choose the browser or account copy when enabling, and resolve detected multi-device conflicts. The panel is gated on the existing local study-data consent.
- Added recovery for a successful server write whose response was lost: if the remote snapshot equals the local snapshot, the client adopts the newer revision instead of reporting a false conflict.
- Verified API tests 27/27, web tests 18/18, root lint including extension tests 3/3, and `npm run build:vercel` passed. One initial API test run exposed an incomplete fake model projection; the fixture was corrected and the full suite then passed.
- Limitation: sync is opt-in and revision-safe, but polls only while the app is open. Live MongoDB/two-device validation, hosted infrastructure, backup restore, and deployment remain outstanding. Chat history is not part of the synced study snapshot.

### 2026-12-06 — Account database readiness

- The unauthenticated account-service status now reports database readiness. The Account page checks it before requesting the current user and shows the existing local/hosted storage-unavailable guidance immediately when MongoDB is disconnected.
- Rechecked the local service: the web app responds with HTTP 200, `/api/account/status` reports `databaseReady: false`, and `/api/ready` correctly returns 503 while MongoDB is unavailable. API tests 27/27, web tests 18/18, lint (including extension checks 3/3), and the Vercel build passed.
- Local development servers are running on 5174/4000 in this environment. MongoDB, Docker, a GitHub StudyLoop repository, and a Vercel StudyLoop project are still absent or unconfigured, so authenticated storage and deployment remain blocked.

### 2026-12-06 — Account deletion and browser-local data

- Account deletion now offers a separate checkbox to also erase the current browser's StudyLoop data for that account. It clears that account's local snapshot and sync metadata, switches back to the guest owner, and reloads the guest's saved state without overwriting it. By default, deletion still preserves the local copy.
- The confirmation and help text make the scope explicit: other accounts and the guest demo are preserved, and offline copies on other devices must be cleared separately.
- Added a regression test that reloading the active owner after deletion preserves guest demo data. Verification: API tests 27/27, web tests 19/19, lint including extension tests 3/3, and `npm run build:vercel` passed.
