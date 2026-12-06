# Decisions

## Opt-in account study sync (2026-12-06)

- Sync the versioned study snapshot only after an explicit per-account opt-in and the existing study-data consent. Use timestamp compare-and-swap for every write; never silently merge conflicting whole snapshots.
- Poll for remote changes while the signed-in app is open. If both devices changed, ask the student which copy to keep. Turning sync off leaves the existing account backup intact; do not imply background or push delivery.
- Chat history remains browser-local and outside the sync snapshot until its retention and consent rules are separately defined.

## Backup ownership and stale-write protection (2026-12-05)

- On first sign-in from a browser with no account backup, ask before uploading that browser's study records. Keep the guest/browser copy even after association so account switching does not erase it.
- Make manual account-backup saves conditional on the last `updatedAt` value the device read. Return a conflict instead of silently overwriting a newer backup from another device.
- Use MongoDB-backed fixed-window rate-limit counters for account, invite, and server-timed focus endpoints. Store an HMAC of the requester identifier, expire buckets with a TTL index, and fail readiness if the unique bucket index cannot be created.
- This is conflict-safe manual backup, not automatic cross-device sync. Keep that limitation explicit until a full sync flow handles multi-device reconciliation.

## Study-site names and storage boundaries (2026-12-05)

- Resolve a short curated list of study-site names locally in the extension popup instead of calling an AI model. Unknown names must be entered as a domain so the app does not guess a wrong or broad allow rule.
- Keep browser-local study records in localStorage for the prototype. Local MongoDB is only used for explicitly created local accounts and manual backups; it is not a hosted sync service.
- For a future Vercel pilot, use a managed external database such as MongoDB Atlas and deploy a production-capable API/auth flow. Do not store persistent user records in a Vercel Function's writable temp directory.

## Focus distraction picker (2026-12-05)

- Put common distraction choices in the StudyLoop Focus browser-extension popup with a custom-domain field. The desktop extension blocks web navigation only; it does not claim to stop installed Windows or Android apps.
- Request optional host access only when the user saves the chosen site list from the extension popup, where the browser permission prompt is tied to a clear user action.
- Version the downloadable extension ZIP when its contents change so an in-use download file is not overwritten and the Settings/setup links always point to the current package.

## Extension distribution and local pairing (2026-12-05)

- Serve the Chrome extension ZIP from the web app's public downloads path and use a fixed public manifest key so every copy of the downloaded package has the same ID as the local web bridge.
- Keep the browser's native one-time Developer mode / Load unpacked setup explicit. Do not imply a ZIP can silently install itself; store publication is needed for one-click installation.
- The extension's external message allowlist remains local-only until StudyLoop has a stable HTTPS deployment origin. Add only that exact origin to the extension manifest and sender validation when deployment is chosen.
- Group settings by Control, Profile, Data, and Extension. Prefer native dropdowns with consistent styling to preserve platform keyboard and touch behavior.
- A selected focus length is the target focus time for both timer modes. Pomodoro breaks pause extension blocking and do not add to recorded focus minutes.

- **Project location:** `D:\Coding\Projects\StudyLoop`, as requested. The existing `College Companinon` directory is at `D:\Coding\College Companinon`.
- **First increment:** establish the monorepo and health endpoint, then implement the Home and navigation as a responsive design prototype. Keep the visual direction from the supplied mockup: deep teal, warm cream, persimmon, banana yellow, a quiet floating nav, and a sunrise motif tied to the best focus window.
- **Data in this increment:** UI examples are local demo data only. No credentials, marks, browsing activity, or real student data are collected or sent to a server.
- **Persistence:** working study data stays in browser local storage. A development-only local account can save one manually requested backup per account in MongoDB on this computer. There is no automatic sync or hosted storage.
- **AI:** the local 7- or 14-day plan uses transparent rules; it is not AI-generated. A real AI service and validated plan generation are later phases.
- **Extension:** added an optional Manifest V3 extension with editable blocked/allowed domains, allow-only mode, local declarative redirects, and session synchronization for screen focus. It must be manually loaded and configured; it is limited to local development origins and top-level navigation. It does not inspect or store page content or browsing history.
- **Design direction:** StudyLoop connects study habits with results for students. The Home screen should feel calm, honest, and warm, like a study desk at first light. The meaningful moment is the upcoming exam countdown; the orbiting sun is the signature that links first light to the student's best focus window. Keep one clear next action and let the study data carry the visual interest.
- **Design review:** applied the selected Charles skills to the Home screen. Removed duplicate best-focus information, decorative weekly bars, redundant helper copy, and wide uppercase labels. Kept the requested teal, cream, persimmon glow, yellow sun, subtle grain, and floating navigation.
- **Local MVP increment:** made Sessions, Subjects, Marks, Insights, Plan, and Settings functional using browser local storage. The 7- or 14-day plan is deterministic, explainable, and uses exam dates, available hours, marks, recent study history, and repeated focus ratings to place the first block.
- **Focus session behavior:** pause timing persists with the active session, ratings and corrected durations feed the weekly dashboard, and an inactivity check-in offers “Yes, still here,” “Writing notes,” or ending the session. The check-in measures inactivity in the web tab. The optional extension pauses blocking when the student pauses a screen session.
- **Data safety:** added a local JSON export and a confirmation-protected clear-data action. Account deletion removes the local account and its server-side backup; it leaves browser data intact. Verified class aggregates and production-ready consent, authentication, hosting, and deletion controls are still required before a real student pilot.
- **Prototype setup:** added a first-run notice and local consent gate for optional college, branch, and semester details. It states what stays in browser storage and what is not collected; it does not claim account signup or production privacy consent.
- **Local account increment:** added development-only registration and sign-in, salted scrypt password hashes, opaque HttpOnly sessions, explicit local server-storage consent, strict backup validation, manual backup/restore, and account/backup deletion. The API is loopback-only, account routes are disabled in production mode, and this is not cloud sync or suitable for real student data.
- **Welcome flow:** new visitors now see a public how-it-works page before the local account form. The explainer shows four steps and current feature boundaries, with a CSS 3D spiral-library scene whose book transforms track scroll directly. Reduced-motion users see the same spiral without scroll-driven movement; the local demo remains available without an account.
- **Timetable coach:** added a local `/coach` workspace for timetable import/review, next-seven-day class listings, daily availability, study windows, commute buffers, breaks, fixed commitments, and personal constraints. CSV and simple text imports are parsed in the browser; PDF/image parsing requires explicit AI data-sharing consent.
- **AI boundary:** the coach uses the server-side OpenAI Responses API only when configured in `.env` and the user opts in for each request. Responses use `store: false`, bounded inputs/outputs, a local request limit, and no tools. The optional study summary has a separate checkbox. The plan is validated against dates, subjects, available hours, preferred study windows, classes, commitments, and breaks; the user reviews it before it replaces the Plan page.
- **Timetable backup:** bumped manual account backup to schema v2 while keeping schema v1 backups restorable. Timetable and availability are included in an explicit MongoDB backup; AI chat history remains browser-local and is included only in the local export.
- **Local database setup:** added a Docker Compose MongoDB service bound to loopback with a persistent named volume and `db:start` / `db:stop` npm scripts. Accounts remain development-only; production auth, email verification, password recovery, and a hosted deployment still need separate work.
- **Attendance foundation:** start with a private manual attendance ledger. Unmarked held classes stay uncertain, the UI shows a low/high estimate, and warnings and safe-bunk guidance use only the low estimate. Official portal totals can anchor each subject; only later occurrences are counted. “Excused” and personally marked “not held” occurrences do not add to the denominator. No location or peer-presence data is collected in this phase.
- **Academic calendar:** quizzes, tests, assignments, and lab submissions are personal events until section sharing is built and reviewed. Each event can carry a subject, date, optional time, and topics. A local daily check-in distinguishes a tracked session from studying without one; it remains browser-local.
- **Attendance backup:** account backups now use schema v3 for term settings, per-subject requirements, official anchors, per-class decisions, personal calendar events, and daily check-ins. v1 and v2 backups remain restorable with empty defaults for the new fields.
- **Plan integration:** local study plans avoid classes and fixed commitments, include commute and break buffers, avoid timed assessments, prioritize imminent deadlines, and increase priority for subjects below their attendance target when a baseline exists. AI context includes attendance aggregates and event titles/dates only after the separate study-context opt-in.
- **Next phases from the addendum:** section join codes and shared timetable/calendar need server-backed membership and moderation. Android presence, cross-device app blocking, and friends/groups follow after the no-location attendance flow has been used and reviewed. Do not retain raw coordinates or expose attendance to peers.
# Phase 7: sections and shared timetables

- Sections require a signed-in local account and the configured MongoDB; browser-local study data remains available without either service.
- Section invite codes use 10 uppercase characters and omit visually ambiguous `I`, `O`, `0`, and `1` characters.
- A user may belong to one section at a time. Only the section creator can publish or replace the shared timetable; members can copy it into their private timetable and review it locally.
- Shared timetable slots contain class names, weekly day/time, type, and room only. User-specific attendance, subject marks, and profile data are never shared with the section.
- This folder had no Git repository when Phase 7 began, so there was no earlier phase history or remote to continue. Creating `.git` was denied by the workspace filesystem, so this phase cannot be committed here. Publishing also requires a configured remote.

# Attendance spec implementation

- Safe-bunk count follows the full attendance spec: maximum future classes that can be missed while still finishing at or above the target, based on the low estimate and the number of scheduled classes left before term end.
- Recovery guidance now distinguishes a mathematically required attendance streak from whether enough classes remain in the semester to complete it.
- Automatic phone presence is not implemented in this increment. When added, an inferred location result must remain unconfirmed for low-end calculations until the student confirms it.
- Home shows the first three classes and lets the student confirm a completed class as Here or Missed. Future classes remain unmarkable; the home action is stored as a user-finalized manual attendance record.
- Subject cards include the eight most recent completed occurrences within a bounded 56-day lookback, starting after the portal anchor or term start. Their statuses can be corrected inline; older entries remain available through date review.
- The web dev server prefers port 5173 and falls back to the next available port when it is occupied, so startup always prints the address actually serving the app.
- Account export combines browser-local study data with the server-held account backup and section metadata; the server never invents or exports other members' identities. Account deletion removes the user's section membership, hands section ownership to the first remaining member, and rotates the join code to invalidate the deleted account's old invite.
- Join-code bytes are rejection-sampled instead of reduced with modulo, removing distribution bias while retaining the existing 10-character format.
- Focus sessions keep the existing elapsed timer as the default and add Pomodoro as an optional timer mode with configurable 25/50-minute focus blocks and 5/10/15-minute breaks. Breaks are excluded from the suggested study-minute total; the student can still correct it before saving.
- The timer uses a calm circular progress ring. Pomodoro advances between focus and break phases automatically while the existing session-level pause/end controls remain available.
- “Most-loved” focus time means the highest mean user rating within a two-hour local-time bucket, requiring at least three rated sessions before showing a confident window or enabling reminders.
- Best-focus reminders are opt-in, require an explicit browser-notification permission action, are limited to one per local calendar day, and only run while the StudyLoop page remains open. They are suppressed during an active session and shown only while the document is hidden or there has been no app interaction for 30 minutes.
- The existing Chrome extension is part of the project; this increment adds a dedicated in-app setup guide from Settings rather than silently installing it or widening its permissions.
- Study-data backup schema v4 preserves timer mode, Pomodoro phase data, and the reminder preference while continuing to accept schema v1–v3 backups.
- Follow-up: new profiles now default to Pomodoro; the break starts at roughly one-sixth of the selected focus goal (5–15 minute range), unless a student customizes it. The session shows both the current Pomodoro countdown and remaining session-goal time. Completion time is calculated from the timer; it is not asked as a manual minutes value.
- Website aliases use a small local mapping table for common blockers and study destinations. This avoids sending browsing choices to an AI service; unknown names must be supplied as a domain.
- Paper sessions apply the same browser website-blocking rules as screen sessions. Pausing either mode removes the rules until resume.
- Incomplete session tasks can be moved to a general browser-local To-do list at completion, or the student can extend focus by 10 minutes. General tasks are included in user data export.
- Gemini support uses the REST `generateContent` API with a server-only key and structured JSON output for timetable and plan responses. The existing user opt-in remains required. The provider/model stays configurable; no API key or provider request is included in the repository.
- Attendance estimates now display one selected subject at a time to shorten the page and make the estimate easier to scan.
- Future options are parked in `docs/FUTURE_IDEAS.md`; they are not enabled features.

# Personal and friend streaks; production readiness

- Personal streaks are a lightweight browser-local summary of study days and appear in Home and the profile menu. Friend groups are separate and count only completed sessions recorded by the authenticated server timer; they do not treat hand-entered/manual sessions as verified focus.
- Profile and timer follow-up: the profile menu shows current/best personal streak and account links; account details include server session revocation. Pomodoro break limit is a per-session choice (0–4, default 2); early break ending resumes focus, pause/resume preserves the remaining break time, and completed sessions record the number of breaks used.
- Student levels and imports: School profiles keep private attendance records and estimate ranges but do not apply the college 75% target or safe-bunk language. Batch CSV/TSV/JSON/TXT import remains browser-local, suggests a destination, asks for subject matching, and requires confirmation before changing account display name. PDF/image marks extraction is not silently sent to an AI provider.
- A friend group is invite-only and limited to five members. The group's daily rule is everyone or at least 80%, with a configurable goal capped at two hours and an effective four-hour daily credit cap per person. Friends see profile names, current focus status, today's minutes, and streaks; no email, marks, subject names, attendance, or study plan is shared.
- Friend-streak routes stay development-only until production hosting, managed data storage, email, durable rate limiting, backups, account recovery, privacy review, and operations are ready. The avatar menu exposes a Friends page, but it must not be described as a production social service.
- If a server-timed focus session remains active for more than 12 hours after a browser/device interruption, the next start finalizes it so an abandoned session cannot block the account indefinitely.
- See `docs/PRODUCTION_READINESS.md` for the current public-launch checklist. Do not remove development guards to make the local service appear deployed.
- The API can be hosted behind HTTPS using `API_HOST`/`PORT`, but student endpoints remain closed in production until `ENABLE_STUDENT_ACCOUNTS=true`. That switch validates the HTTPS origin, a non-local MongoDB URI, and Resend settings at startup. State-changing `/api` requests must carry the exact allowed `Origin`; this guards browser-cookie flows but does not remove the need for a deployment-specific security review.
- Production runs the Vite build from the same Express origin to keep authenticated API requests same-site; deployment must run the build before `apps/api` starts. The Mongo study-backup model accepts schema versions 1–4, matching the shared validation schema and current browser export shape.
- Password recovery sends a random 30-minute token, stores only its SHA-256 hash, returns a generic request response, and revokes existing server sessions after a successful reset. Unverified accounts cannot reset passwords; email ownership must be verified first.
- Account links carrying email-verification or password-reset tokens are allowed through the app's consent gate so a user can complete account recovery on a fresh browser. Reset form also asks for a matching password confirmation.

# Timetable term metadata

- Decision: store the active timetable's term label and dates alongside the schedule; reuse the attendance term dates so class estimates and the timetable share the same academic boundary.
- Decision: importing a new timetable is an explicit replacement with a confirmation that names the previous and new terms. Local study history is preserved.
- Decision: export schema v5 accepts all existing v1–v4 backups so users can restore older data without losing compatibility.
- Decision: account backups use the same current v5 payload as local exports; the database version field accepts v5 while retaining v1–v4 compatibility.
- Verification: add focused automated coverage for v5 term metadata and Pomodoro break pause/resume persistence so these behaviors remain protected during later changes.
- Decision: friend-group streak days follow the time zone saved on that group, independent of server time; calendar arithmetic uses date keys rather than elapsed 24-hour periods.
