# Security notes

StudyLoop is a local development prototype. In development the API binds to `127.0.0.1`; account routes are disabled unless the server is explicitly in development mode, and Coach AI routes remain development-only. A gated production configuration exists, but it does not make the app deployment-ready. Do not expose the development server to a public network or use real student data.

## Current protections

- Passwords are stored as scrypt-derived verifiers with random salts. The password itself is not stored.
- Accounts require a single-use email verification token before login. Reset links are single-use, expire after 30 minutes, and password reset revokes existing sessions.
- Login uses an opaque random session cookie marked `HttpOnly` and `SameSite=Lax`; only a hash of its token is stored in MongoDB. Sessions expire after 30 days, and users can revoke other active sessions.
- State-changing account, section, and coach operations validate the request origin.
- Account and study-data API responses are not cached. The API sends `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and a restrictive `Permissions-Policy`.
- Request bodies and shared section/timetable inputs are bounded and schema-validated.
- Production account startup checks require an HTTPS web origin, remote TLS-enabled MongoDB, email sender settings, and an explicitly configured proxy hop count. Verify sender-domain ownership with the provider and confirm that the host matches those settings; startup checks cannot establish either fact.
- Export is scoped to the signed-in user. Account deletion also removes that user's section membership; creator ownership transfers to a remaining member and the join code rotates.
- Study marks and attendance remain in browser storage in the current product flow. Location tracking and Android presence are not implemented.

## Before any hosted pilot

Use a production identity/session design, short session lifetime and revocation controls, persistent rate limiting, explicit CSRF protection, and verify the configured production CSP/security headers against the deployed web document. Add server-side consent records, tested backup/restore, database-backed authorization/deletion tests, and reviewed HTTPS/deployment configuration. Do not enable a real AI key for a server reachable by untrusted users until consent, quotas, monitoring, and provider data handling have been reviewed.

The API's local response headers do not configure the Vite web document or a future hosting proxy. HSTS is emitted only when `NODE_ENV=production`; it must only be used behind HTTPS.
