# NexBoard

NexBoard is a collaborative infinite canvas with an independent PostgreSQL/Supabase backend, object-operation sync, direct Cloudflare R2 uploads, Stripe billing, a Railway API/worker, and a separate MFA-protected admin application.

## Repository

- `src/` — React/Vite product frontend
- `server/` — Fastify API, worker, migration tooling, and Docker images
- `admin/` — separate NexBoard Control application
- `packages/contracts/` — shared validated API contracts
- `supabase/` — PostgreSQL migrations, seed data, RLS tests, and local configuration
- `deploy/` — Railway and R2 configuration examples
- `docs/` — architecture, deployment, migration, recovery, and troubleshooting

## Local development

Prerequisites: Node.js 22, Docker Desktop, and the Supabase CLI. Stripe CLI is needed only for billing-webhook testing.

```powershell
npm install
supabase start
supabase db reset
Copy-Item .env.example .env.local
Copy-Item server/.env.example server/.env
Copy-Item admin/.env.example admin/.env.local
```

Fill the local Supabase URLs/keys printed by `supabase status`. Use a development R2 bucket or S3-compatible store and Stripe test-mode keys. Never place a service key, database URL, R2 secret, or Stripe secret in a `VITE_` variable.

Run the services in separate terminals:

```powershell
npm run dev:api
npm run dev:worker
npm run dev
npm run dev:admin
```

Open `http://127.0.0.1:5173` for NexBoard, `http://127.0.0.1:5174` for NexBoard Control, and `http://127.0.0.1:8787/docs` for the API documentation.

## Verification

```powershell
npm run lint
npm run typecheck:all
npm run test:all
npm run build:all
npm run test:db
npm run test:browser
npm run migrate:base44:dry-run
```

The database and authenticated browser suites require their documented local services. See the [current Vercel/Office cutover](docs/deployment/vercel-office-cutover.md), [canvas and Office audit](docs/canvas-office-audit.md), [implementation report](docs/implementation-report.md), [deployment setup](docs/deployment/setup.md), [architecture](docs/backend/architecture.md), [migration cutover](docs/migration/cutover.md), and [recovery](docs/backend/recovery.md).
