# KrishiSync pilot architecture

The React workspace and the repository Vercel configuration target the same FastAPI application. The live deployment revision is unverified.

React ? FastAPI ? PostgreSQL
           ?
    verified Supabase JWT

Accounts store the provider subject and server-assigned role. Farms reference their owning account. A farmer role dependency and an owner-filtered query protect the farm collection. Self-enrollment accepts farmer, buyer and consumer. Provision administrators separately. Apply the numbered SQL migrations in ascending order.

## Local execution

Run docker compose up -d db. The development database initializes the supplied migration on first startup. Install dependencies with python -m pip install -r service/requirements.txt. Copy .env.example to .env and configure DATABASE_URL with the local development password from compose.yaml and AUTH_ISSUER with your project's asymmetric JWT issuer. Install python-dotenv for Uvicorn env-file support. Start python -m uvicorn service.main:app --env-file .env. Open /docs for the interactive API.

GET /api/health checks process liveness. GET /api/ready checks database connectivity and account table availability. PUT /api/me enrolls the authenticated subject. GET and POST /api/farms list and register private farms. Supply the provider access token as a bearer credential.
## Current entry points

Browser → React farmer workspace → /api → service.main → PostgreSQL
Browser → configured HTTPS authentication issuer → short-lived access token

The Vercel Python entry point now imports the same API as local Uvicorn. Run all numbered migrations in order on an existing database. Fresh Compose volumes initialize all migrations automatically. Supply VITE_AUTH_ISSUER and VITE_AUTH_PUBLIC_KEY before building Vite. Use a provider publishable key. Run npm ci and npm run dev for the frontend. The development proxy forwards /api to localhost:8000. POST /api/voice/resolve validates the authenticated farmer and resolves a transcript without mutating records.

Apply migrations 001 through 004 in order. POST /api/farm-events appends a dated entry. GET /api/farms/{id}/timeline returns private history. GET /api/market/estimate returns the available baseline evaluation. GET /api/farms/{id}/simulation combines it with recorded farm expenses. Run python -m pytest with pytest and httpx installed. TEST_POSTGRES_URL can identify a disposable PostgreSQL database where the suite creates and drops its own schemas.

