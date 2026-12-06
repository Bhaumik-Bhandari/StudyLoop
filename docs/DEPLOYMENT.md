# StudyLoop deployment readiness

StudyLoop currently runs as a local prototype. Production account routes are implemented behind an explicit startup gate. A StudyLoop Atlas project and free MongoDB cluster exist, but the Atlas IP access list is empty and the app is not connected to it. No Vercel StudyLoop project or deployment is linked yet. Do not enable public accounts until the launch gate below is met.

## Current architecture

- The Express API can serve the built Vite app and API on one HTTPS origin.
- Browser study records remain local until the user chooses an account backup or explicitly enables automatic sync. Sync is opt-in, uses conditional revisions to detect concurrent edits, and polls for remote changes while the app is open; it is not push/background sync. Conflict resolution asks the user which copy to keep.
- MongoDB stores account identity, verification/reset tokens, sessions, manual or opt-in synced study snapshots, sections, and server-timed friend focus records. Use a managed MongoDB service with TLS, restricted network access, and tested backups; never expose a laptop database to the internet.
- Account routes require `NODE_ENV=production`, `ENABLE_STUDENT_ACCOUNTS=true`, an HTTPS `WEB_ORIGIN`, a reachable API host, a TLS-enabled remote `MONGODB_URI`, and a verified Resend sender/API key. Missing or obviously local values fail startup. These checks do not validate ownership, access controls, or backup recovery.
- The Coach AI API remains development-only. Do not enable or proxy real provider keys through the public app until consent, quotas, data minimization, and provider terms have been reviewed.
- The Chrome extension is distributed as an unpacked ZIP for manual installation. It currently allows only localhost StudyLoop origins and will not connect to a hosted app until the exact HTTPS domain is deliberately allowlisted in both the extension and web/API configuration, followed by a rebuilt package. Store publication is a separate step.

## Before enabling public accounts

1. Choose a host that supports the combined Node service, HTTPS, persistent secret configuration, health checks, and graceful restarts. Configure and verify `WEB_ORIGIN`, `TRUST_PROXY_HOPS`, and the port/bind settings for that host.
2. Provision managed MongoDB with a dedicated least-privilege database user, TLS, network restrictions, encryption at rest, and automated backups. Perform a restore drill before adding real accounts.
3. Configure a verified email domain and Resend sender. Test verification, resend, password reset, token expiry, and device-session revocation end to end.
4. Verify the configured Content Security Policy and response headers in a Vercel preview; add structured redacted logs, error monitoring, uptime alerts, request IDs, database index/migration checks, and an incident/recovery runbook.
5. Finish database-backed tests for account isolation, export/delete cascades, restore, and concurrent friend-group updates. Review CSRF/origin behavior, cookie settings, proxy trust, request limits, and all exact deployment dependencies.
6. Define durable versioned consent for server backups and each AI sharing purpose; enforce consent server-side. Keep Coach AI disabled until per-user quotas, privacy disclosures, prompt/data minimization, and provider retention terms are approved.
7. Verify the opt-in sync snapshot against real MongoDB across two browsers: data coverage, stale-write conflicts, offline recovery, conflict-choice flows, disabling sync, export, deletion, retention, and backup coverage. Chat history and browser-only state outside the versioned study snapshot remain local. Sync requires the app to be open and online; do not promise background delivery.
8. Complete age eligibility and student/minor privacy review, publish privacy/terms and support contacts, and define retention and data residency before a public pilot.
9. Prepare the browser extension for the production domain, review requested permissions, and use a browser store or signed organization distribution for easier updates. The ZIP currently requires Developer mode and manual loading.
10. Run an invite-only pilot with synthetic data first. Exercise account isolation, outage/recovery, deletion, mobile layouts, low-end performance, rollback, and support response.

## Vercel deployment preparation

The repository is prepared for a single-origin Vercel deployment using the existing Express API and Vite SPA:

- The root `index.js` exports the Express app for Vercel. Importing the app does not start a local listener; `npm --prefix apps/api start` still starts the local server.
- Vercel serves static files from the root `public/` directory and ignores `express.static()`. `npm run build:vercel` builds the web app, then copies its output into the generated root `public/` directory. That directory is ignored by Git.
- `vercel.json` installs each package and runs the Vercel-specific build. API requests stay same-origin with the web app, so browser cookies and origin checks use one deployment domain.
- `vercel.json` now applies the production browser security headers and Content Security Policy to Vercel-served static files; the Express middleware applies the same policy to API and locally served responses. Verify it in a preview because Vercel's CDN and browser behavior have not yet been exercised against a deployed build.
- Set `WEB_ORIGIN` to the exact HTTPS production origin. Do not enable `ENABLE_STUDENT_ACCOUNTS` until the production MongoDB Atlas URI, verified Resend sender, cookie/proxy settings, and backup/recovery checks are ready. Never commit those values.
- Set a stable random `RATE_LIMIT_HASH_SECRET` in Vercel for all deployment environments that use student accounts. The app can use `MONGODB_URI` as a fallback, but a dedicated secret keeps rate-limit hashes stable if the database credential rotates. Do not use a `VITE_` prefix.
- A Vercel project named `studyloop` exists in the personal team and is configured for Node 22, the repository-root build, and the Mumbai function region. The private repository `Bhaumik-Bhandari/StudyLoop` is initialized on `main` (current import commit `db464c2`) and contains the 118-file application source. Vercel is not connected to the Git repository and no deployment or domain exists yet. The local Vercel CLI currently reports logged out, and the Vercel connector is unavailable in this session.
- The Atlas `studyloop-main` cluster is free, and the project has a scoped `studyloop-app` database user. The Atlas access list is empty, so no application can currently connect. Keep it that way until the hosting path has a stable, restricted egress address; do not open Atlas to all IPs as a shortcut.
- The connected Vercel account is on Hobby. Vercel's current pricing lists Static IPs as unavailable on Hobby and as a $100/month per-project add-on on Pro (in addition to the Pro plan). Do not enable a paid upgrade without explicit approval. A lower-cost alternative must provide stable restricted egress or use a different managed database/host combination before real accounts are enabled.
- The Vercel shell has no assigned production domain yet. Set `WEB_ORIGIN` to the exact HTTPS origin once one is selected. Preview domains also need an explicitly configured origin if account flows are tested there.
- Docker Desktop, `docker`, and local MongoDB tools are not installed on the development machine. `npm run db:start` cannot start MongoDB until Docker Desktop is installed and launched.
- The official Vercel CLI is available through npm but is not authenticated in this Windows profile. Sign in with `vercel login` or reconnect the Vercel integration before linking the Git repository.

## Local release checks

From the project root, run `npm run lint`, `npm test --prefix apps/api`, `npm test --prefix apps/web`, and `npm run build`. A successful build proves that the source compiles; it does not satisfy the production release gate or prove deployed database/email/security behavior.

## Release gate

Do not set `ENABLE_STUDENT_ACCOUNTS=true` on a public host until HTTPS hosting, managed storage, email delivery, origin/cookie settings, monitoring, tested backups, privacy review, and account lifecycle flows have all been configured and tested together. Never put production secrets in source files, chat, or client-side `VITE_` variables.
