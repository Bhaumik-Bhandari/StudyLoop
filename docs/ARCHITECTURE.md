# StudyLoop architecture (current prototype)

## Stack and folders

- `apps/web`: React 19, React Router, Redux Toolkit, and Vite. Pages live in `src/pages`; app state/reducers are in `src/state/appSlice.js`; local attendance, timetable, and API helpers live in `src/lib`.
- `apps/api`: Express 5, Mongoose, and Node's built-in crypto. Routes are assembled in `src/index.js`; account/session routes are in `accounts.js`, sections in `sections.js`, and optional AI routes in `coach.js`.
- `apps/extension`: Manifest V3 Chrome extension. Popup and service worker manage local site lists, session state, alarms, and declarative blocking rules.
- `packages/shared`: Zod request/backup schemas shared between the API and web app.
- `scripts`: development helper scripts. `compose.yaml` runs loopback-only MongoDB with a persistent Docker volume.

## Data storage and trust boundaries

The working profile, subjects, tasks, focus sessions, marks, timetable, attendance marks/baselines, assessment calendar, check-ins, and plan are stored in browser local storage. They can remain local, be manually backed up, or be explicitly synced as a versioned snapshot in MongoDB. Sync uses revision checks and foreground polling; conflicts require the student to choose which copy to keep. Chat history remains local and is outside the synced snapshot.

MongoDB currently stores `User`, `AuthSession`, `StudyData`, and `Section` documents. Passwords use salted scrypt hashes; session tokens are random opaque cookies whose SHA-256 hashes are stored server-side. Accounts and section routes are disabled outside development. MongoDB is configured through `.env`; never copy values from that file into docs, logs, or source control.

The API binds to `127.0.0.1`. `/api/account` handles development accounts, sessions, manual backup/restore, and account deletion. `/api/sections` requires a signed-in local account and checks section membership for reads or creator ownership for timetable writes. `/api/coach` accepts client-supplied timetable/context after a same-origin check; AI calls are disabled unless the development API has a provider key and the user submits the UI opt-in. The provider request uses `store: false`; no raw request body is logged.

The extension stores its rules/settings and active focus session in `chrome.storage.local`. Its DNR rules act on top-level navigation and do not inspect or persist visited URLs or page content. Browser storage and the extension are separate local stores.

## Main flows

1. **Welcome/onboarding:** browser-local consent/profile setup, then the Home dashboard. App pages require local consent; a deep link may redirect to Welcome until it is accepted.
2. **Focus:** Home dispatches a session into Redux/localStorage. Optional extension messages mirror start, pause, and end state; extension alarms survive worker suspension.
3. **Attendance:** timetable occurrences are derived in the browser from recurring slots; the student manually records each class. The browser calculates a low/high range from local records and optional portal anchors. No location is collected.
4. **Plan:** the standard deterministic planner runs in the browser using subjects, exams, class timetable, personal events, marks, focus ratings, and attendance estimates. The separate AI planner receives only the submitted request context after the opt-in.
5. **Sections:** local account members may create/join a section with a code. Only the creator can replace the shared timetable; a member copies slots into their own browser data. Personal marks and attendance are not shared.
6. **AI coach:** timetable text/files and questions are sent to the configured provider only when the explicit sharing option is submitted. Optional study summary is separately selected in the UI. AI output is validated before use and rendered as text.
7. **Export/delete:** Settings exports/deletes browser-local app state. The account export downloads browser-local state plus server account/backup/section metadata. Account deletion removes the server account, backup, sessions, and section membership; when the creator leaves a section with members, ownership and a rotated join code are handed to a remaining member. Browser-local data remains unchanged.

## Development and deployment boundary

Run `npm run dev` for loopback web/API development and `npm run db:start` for local MongoDB. The normal study flow works without MongoDB; local accounts, backups, and sections do not. This is not production-ready: no hosted account service, production auth, email verification/recovery, or location-based attendance exists. See [DEPLOYMENT.md](./DEPLOYMENT.md), [SECURITY.md](./SECURITY.md), and [PRIVACY.md](./PRIVACY.md) before any hosted pilot.
