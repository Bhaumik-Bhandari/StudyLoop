# StudyLoop threat model (prototype review)

## Scope and assets

Assets: account email and password verifier, session cookies, private marks and attendance, timetable/availability/notes, study plans and sessions, optional AI prompts and uploads, section join codes/shared timetables, and extension rules/session state. The server currently binds to loopback and account/section/AI provider routes are intended for local development only. Most study data remains in one browser profile.

## Threats and current controls

| Threat | Current controls | Remaining risk / next work |
|---|---|---|
| Account takeover / credential guessing | Scrypt with random salts, 12-character minimum, email verification, opaque random session token stored as a hash, `HttpOnly`/`SameSite=Lax` cookie, generic login error, short-lived single-use hashed verification/reset tokens, password reset revokes all sessions, users can revoke other devices | Sessions last 30 days; no refresh reuse detection or per-account throttling, and rate limits are process-local and IP-based. Registration reveals an existing email. Require deployment-specific session, abuse, and enumeration review before public accounts. |
| CSRF / cross-origin writes | State-changing account/section/coach routes check an allowed `Origin`; session cookie is `SameSite=Lax`; CORS is allowlisted for the local web origin | No explicit CSRF token; development CORS accepts a range of loopback ports. Reassess when deploying and narrow to configured origins. |
| IDOR / another student's records | Manual backup queries are scoped by authenticated `userId`; section reads require membership and timetable replacement requires `createdBy`; account export selects only the user's own account, backup, and section metadata | No route-level IDOR test matrix or database-backed deletion integration test. Account deletion removes section membership; a departing creator transfers ownership and rotates the join code, while an empty section is deleted. |
| Section code guessing or abuse | Ten-character alphabet omits ambiguous characters; join attempts are rate-limited per IP; the 32-symbol alphabet has no modulo bias; creator deletion rotates the code | Rate limiting is in-memory/IP-only; codes have no normal owner revocation or member-removal workflow. |
| AI abuse, prompt injection, or unintended data sharing | Coach provider routes are development-only; same-origin check, request size/schema caps, process-local per-IP limits, timeout/output cap, strict extracted schedule/plan schemas, file signature checks, and instructions treat user content as untrusted | Consent is a UI/request flag, not a durable server-held consent record; there is no authenticated per-user quota or provider mock test. User-selected timetable files and opted-in prompts go to the configured third-party provider; metadata is not stripped first. Never expose a real key to untrusted callers. |
| XSS / malicious user text | React renders user text as text; coach output is not inserted as HTML; Zod bounds most stored fields; API and Vercel static responses configure `nosniff`, `DENY` framing, no-referrer, restrictive device permissions, same-site resource policy, and a production Content Security Policy | Validate the deployed CSP against every page and asset in a preview before production; keep the policy narrow and avoid `dangerouslySetInnerHTML`. |
| NoSQL/operator injection | Mongoose queries are built from fixed filters and validated scalar values; request bodies use strict Zod schemas | Keep raw request objects out of Mongo filters/updates. Add explicit injection regression tests. |
| Upload abuse | Coach accepts only PDF/PNG/JPEG/WebP signatures, filename extension match, and <=2 MiB decoded payload; files are sent directly and not saved by the server | No malware scanning or metadata stripping. Keep this local/opt-in; skip image features if safety cannot be improved without heavy dependencies. |
| Extension compromise / privacy leakage | Optional host permissions, user-configured domains, DNR main-frame rules, no content scripts, storage local to Chrome, no URL/history logging, external messages restricted to local dev ports, sender/message validation, and automated schema-boundary checks | Allow-only mode legitimately requires broad origin permission. Chrome permission UI and blocking behavior still need manual smoke checks; see `apps/extension/TESTING.md`. |
| Data loss / incomplete deletion | Browser export and delete controls; account backup can be restored; MongoDB runs in a persistent local volume. Account export now includes the browser's current data plus the server backup and section metadata; account delete cleans up section membership and rotates the invite code when transferring ownership. The user may also erase that account's local study copy from the current browser without changing other account data or the guest demo. | No scheduled backups/restore test or database-backed deletion integration test. Offline browser copies on other devices and extension settings are not remotely erased and must be disclosed clearly. |
| Secret exposure / service abuse | `.env` is ignored; `.env.example` has placeholders; API avoids logging request bodies and returns generic 500 responses; production student features fail startup when required HTTPS origin, remote TLS MongoDB, proxy count, or email settings are missing | No request IDs, structured redaction logger, or production CSP/deployment review. Startup checks verify that values are present and plausibly shaped; they do not verify ownership, hosting behavior, or database security. |

## Privacy boundaries

- Attendance and marks are browser-local and private in the current prototype; neither location nor visited URLs are collected.
- Shared sections contain section metadata and the shared timetable. Current code has no classmate marks or attendance aggregation.
- Friend groups expose only account display names, focus minutes/status, and streaks to group members; they do not expose marks or attendance.
- AI sharing is an external disclosure to the configured provider. The UI requires an explicit action and separate study-context selection, but server-held versioned consent is not yet implemented.
- Any future location design must be a separate Android-only opt-in, send no coordinates, and leave final attendance to the student. It is not in this build scope.

## First fixes

1. Verify API and static-response security headers plus startup/environment validation on a real preview, including CSP behavior and the actual hosting proxy.
2. Add authorization and deletion-cascade tests; account export and section cleanup are implemented with pure helper tests, but route/DB integration tests remain.
3. Persist explicit versioned AI consent or keep provider calls disabled without it; add request-size, rate-limit, and prompt-injection tests with a mock provider.
4. Add durable per-account and distributed authentication throttling, assess registration enumeration, and decide whether 30-day sessions need shorter lifetime/rotation before public accounts.
5. Extension message schema/sender tests and dependency audit are complete for current lockfiles; keep Chrome permission and blocking smoke checks manual.

See [SECURITY.md](./SECURITY.md) and [PRIVACY.md](./PRIVACY.md) for the prototype's current controls and boundaries.
