# Privacy notes

StudyLoop is an early local prototype, not a public service. The current product stores most study activity in the browser profile. Optional account backup stores account email, a password verifier, consent timestamp/version, and the user's study-data backup in the local MongoDB database.

## Data boundaries

- Marks, attendance records, timetable, focus sessions, and study plans are private to the current browser unless a user explicitly enables account backup. They are not shared with classmates.
- Shared sections expose section details and the shared timetable only. Account export includes section metadata and member count, not other members' IDs.
- Account deletion removes the server account, sessions, saved backup, and section membership. If the person created a section, ownership transfers to the first remaining member and its invite code changes. An empty section is removed.
- Browser-local data is retained when the server account is deleted. The user must clear or export browser data separately through the app's local-data controls.
- Attendance is manually confirmed or edited in the web app. Automatic location-based attendance, coordinates, proximity checks, and Android app blocking are not implemented.
- AI features may send the user-selected timetable or selected study context to a configured model provider. Do not configure a provider key for an exposed server. The current body-level consent flag is not a durable consent record; provider use must remain a development-only, explicit user action until versioned consent is implemented.

## User controls

Use the account export before deleting an account if you need server-held data. Use the app's local export and delete controls for browser-held study data. Deleting browser data and deleting a server account are separate actions.

Before any public pilot, review age and student-data requirements, retention periods, backups, AI provider terms, and the exact consent text with appropriate legal and privacy reviewers.
