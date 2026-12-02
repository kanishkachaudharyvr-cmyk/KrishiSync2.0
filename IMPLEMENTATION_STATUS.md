# Transformation status

## M0 source audit

Baseline 0359e15, clean master tracking origin/master. The README identifies the supplied Vercel site. Deployment commit correspondence remains unverified. Vercel builds Vite assets and delegates /api to Python. React mounts TanStack routes for home, market, farmer and settings. Retain the farm photography, language context and route shell.

The active API defines SQLAlchemy models independently of database.py. Startup creates tables and seeds a mock seller, produce and fixed mandi prices. Unix deployments use a SQLite file under /tmp. Instances cannot share durable inventory. The voice client uses a fixed farmer ID. Phone lookup discloses profile fields without proof of possession. Client-supplied identity does not enforce tenant boundaries. Checkout reads a quantity and then writes its calculated balance, allowing lost updates. Prices and quantities use floating point. Exceptions can expose internal error text. No test suite or migration directory appears in the baseline. These findings come from static inspection.

## Delivery order and verification gates

1. M1 replace legacy authentication and database initialization. Verify cross-user denial, migrations and restart persistence.
2. M2 persist farms, plots, cycles, observations and expenses. Verify ownership on every query.
3. M3 version observed state and store independent what-if scenarios. Validate ranges, units and rounding.
4. M4 publish consented forecasts and compare procurement requirements. Verify two-party agreement transitions.
5. M5 reserve measured stock transactionally and issue sandbox orders. Exercise retries and simultaneous buyers.
6. M6 append custody events with a public projection and audit privileged actions.
7. M7 integrate timestamped providers and account-scoped offline drafts. Verify outage, logout and reconnect behavior.
8. M8 exercise browser journeys, dependency scans and PostgreSQL contention in CI.
9. M9 rehearse the demonstration and backup restore. A pilot requires observed end-to-end success.

Production and pilot release are blocked by the legacy trust model and ephemeral storage. No deployments or live transactions verified.

M1/M2 partial implementation in service/main.py and migrations/. Python syntax compilation passed. The new service is independent of the legacy application. Browser journeys, authentication with a real issuer and database behavior remain unverified.
# Current runtime verification

The Vercel entry point imports service.main and the React entry point mounts the authenticated farmer workspace. Legacy login, voice, query and purchase paths returned 404 under TestClient. No production release was performed. Legacy marketplace UI source remains in the repository for reference.

Three grouped pytest cases passed on SQLite and disposable PostgreSQL. They verify signed fixture tokens, issuer/audience/expiry rejection, independent owners, role escalation rejection, retry-safe farm creation, engine reconnect and deterministic English/Marathi transcript resolution. Hosted sign-in, real audio and commerce are unverified. Type checking passed after correcting the request-body type. Frontend lint finished with ten pre-existing refresh warnings. Initial npm audit reported one moderate and three high findings.

The farmer workspace accepts email/password through the configured provider and stores the access token in memory. Enroll a provider-created test account explicitly. Use the example commands on screen. The browser only submits the reviewed transcript to the backend. PostgreSQL testing used an embedded Windows binary because Docker Desktop was stopped.

Farmer slice extended with a private versioned activity timeline, expense and crop commands, manual provenance-bearing price imports, a weekly baseline and read-only margin ranges. Synthetic model checks establish algorithm behavior only. Five pytest cases passed on SQLite. No live market observations, hosted credentials, real speech metrics, browser journeys or pilot results were available. npm audit fix updated compatible dependencies and reported zero known vulnerabilities across 118 audited packages. Commercial workflows, batch allocation and traceability remain pending.

Final checkpoint: six tests passed on SQLite and six passed on PostgreSQL 19, including import replay, quintal conversion and a forecast-to-margin API journey with synthetic data. Each run emitted one TestClient deprecation warning. TypeScript and the production build passed. CI additionally targets PostgreSQL 16; a hosted CI result is pending.

M6A checkpoint: seven SQLite tests passed. Crop-cycle forecast revisions use optimistic versions and scoped retry keys. Selected-buyer exposure and withdrawal passed. Expense events accept exact paise splits across cycles in the same farm. A cycle-scoped simulation uses only explicitly attributed expenses. Browser and audio verification pending.
