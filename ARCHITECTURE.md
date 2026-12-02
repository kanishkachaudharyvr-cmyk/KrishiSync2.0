# KrishiSync pilot architecture

The replacement API is independently runnable. Vercel and the frontend still target the legacy service.

React ? FastAPI ? PostgreSQL
           ?
    verified Supabase JWT

Accounts store the provider subject and server-assigned role. Farms reference their owning account. A farmer role dependency and an owner-filtered query protect the farm collection. Self-enrollment accepts farmer, buyer and consumer. Provision administrators separately. Apply migrations/001_accounts_farms.sql once to an empty PostgreSQL database.

## Local execution

Run docker compose up -d db. The development database initializes the supplied migration on first startup. Install dependencies with python -m pip install -r service/requirements.txt. Copy .env.example to .env and configure DATABASE_URL with the local development password from compose.yaml and AUTH_ISSUER with your project's asymmetric JWT issuer. Install python-dotenv for Uvicorn env-file support. Start python -m uvicorn service.main:app --env-file .env. Open /docs for the interactive API.

GET /api/health checks process liveness. GET /api/ready checks database connectivity and account table availability. PUT /api/me enrolls the authenticated subject. GET and POST /api/farms list and register private farms. Supply the provider access token as a bearer credential.
