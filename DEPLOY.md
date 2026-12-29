# Deploying LiveCollab

LiveCollab runs a custom Node.js HTTP server ([server.ts](server.ts)) that serves both Next.js 16 and Socket.IO WebSockets on a single port. Deploy it to a persistent Node.js host such as **Railway** (primary) or **Render** (secondary, via [render.yaml](render.yaml)). Serverless-only platforms such as Vercel cannot hold the persistent WebSocket connections or in-memory room state that Socket.IO requires.

## Why Railway?

Railway runs your full `server.ts` process continuously, provisions PostgreSQL in the same project over a private network, handles HTTPS termination, and builds this repo with **Railpack** without a Dockerfile or config file.

```mermaid
flowchart LR
    Browser["Browser Client"]
    subgraph Railway["Railway Service (Single Replica)"]
        Server["server.ts (Node.js)"]
        Next["Next.js 16 App & API"]
        IO["Socket.IO (/socket.io)"]
        Rooms[("In-Memory Room State")]
    end
    PG[("PostgreSQL")]
    Piston["Piston API (emkc.org)"]

    Browser -->|"HTTPS / Auth"| Next
    Browser <-->|"WebSocket"| IO
    Server --- Next
    Server --- IO
    IO <--> Rooms
    Next <--> PG
    Browser -->|"Run Code (direct)"| Piston
```

### 1-minute overview

- **Single replica only:** Active rooms, files, presence, and cursors live in memory inside [server.ts](server.ts) (up to 1,000 rooms, cleared 5 minutes after the last user leaves). Keep replicas at `1` unless you add a shared adapter such as Redis.
- **Built for reverse proxies:** [server.ts](server.ts) binds dual-stack (IPv4 + IPv6) in production, sets `keepAliveTimeout` to `120s` and `headersTimeout` to `125s`, shuts down gracefully on `SIGTERM`, and exits fast if `next.prepare()` fails.
- **DB-independent health check:** `GET` / `HEAD` `/api/health` (and `/health`) return `200` with `Cache-Control: no-store` straight from [server.ts](server.ts) without querying the database, so transient DB blips do not restart-loop active coding rooms.
- **No API key for code execution:** [src/lib/piston.ts](src/lib/piston.ts) calls `https://emkc.org/api/v2/piston/execute` directly from the browser (no env vars required; subject to public Piston availability and rate limits).
- **Reference live URL:** The project's existing Railway deployment is `https://livecollab-production.up.railway.app`. When deploying your own fork, replace `<your-railway-domain>` with your generated domain everywhere below.

---

## Deploy on Railway (Step-by-Step)

### Step 1: Prerequisites

- Access to the repository (`https://github.com/0xqubit5/LiveCollab`, or your fork).
- A **Node.js** runtime matching [package.json](package.json) `engines.node`: `^22.22.2 || ^24.15.0 || >=26.0.0` (built-in `node:sqlite` requires Node 22.13+).
- A [Railway](https://railway.app/) account.

### Step 2: Create a Railway project and add PostgreSQL

1. Open [railway.app](https://railway.app/) and click **New Project** -> **Deploy from GitHub repo**.
2. Select `LiveCollab` (your fork or `0xqubit5/LiveCollab`).
3. In the same project canvas, click **+ Create** -> **Database** -> **Add PostgreSQL** (or prepare an external PostgreSQL URL from Neon or Supabase).

> **Alternative — SQLite on a Railway Volume:** For a single-node setup without PostgreSQL, attach a persistent **Railway Volume** to your web service (Railway automatically injects `RAILWAY_VOLUME_MOUNT_PATH`), set `DB_PROVIDER=sqlite`, and omit `DATABASE_URL`. [src/lib/db.ts](src/lib/db.ts) stores the database at `$RAILWAY_VOLUME_MOUNT_PATH/livecollab.sqlite` (override with `SQLITE_PATH`). Never run SQLite in production without a persistent volume, or user accounts will be wiped on redeploy.

### Step 3: Configure build, start, healthcheck, and restart policy

Open your web service -> **Settings** and set these values:

| Setting | Value |
| :--- | :--- |
| **Builder** | `Railpack` (default) |
| **Build Command** | `npm ci --include=dev && npm run build` |
| **Start Command** | `npm start` |
| **Healthcheck Path** | `/api/health` |
| **Healthcheck Timeout** | `120` (seconds) |
| **Restart Policy** | `On Failure` |

- **Why `--include=dev` matters:** When `NODE_ENV=production` is set, `npm ci` skips `devDependencies` (such as `@tailwindcss/postcss`, `tailwindcss`, and `@types/*` packages) and `npm run build` fails. Keep `--include=dev`.
- **Do not hardcode `PORT` or `HOST`:** Railway injects `PORT` dynamically. [server.ts](server.ts) parses `PORT` (falling back to `3000` if unset) and exits with code `1` if an explicit `PORT` is already in use. Leaving `HOST` unset in production lets Node bind dual-stack so Railway's public edge and private network both work.
- **No `railway.json` / `railway.toml`:** Railway deprecated both config files (hard cutoff **January 1, 2027**) and ignores them on new services. Configure settings in the dashboard above (or with Railway's `.railway/railway.ts` IaC).

### Step 4: Set environment variables

Open your web service -> **Variables**. Add the required variables, then any optional ones you need. See [.env.example](.env.example) for a local reference template.

#### Required variables

| Variable | Example / Value | Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables production mode, dual-stack binding, and secure cookies. |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32` | Required 32+ character signing secret. Better Auth throws in production if unset (no fallback in [src/lib/auth.ts](src/lib/auth.ts)). |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Railway reference variable for the project's PostgreSQL service (replace `Postgres` if you renamed the service), or paste an external Postgres URL. Omit only if using `DB_PROVIDER=sqlite`. |

#### Optional variables

| Variable | Example / Value | Notes |
| :--- | :--- | :--- |
| `DATABASE_SSL` | `true` | Sets `ssl: { rejectUnauthorized: true }` in [src/lib/db.ts](src/lib/db.ts). Only needed if your external Postgres requires TLS and the URL omits `sslmode`. |
| `DATABASE_POOL_MAX` | `10` | Max Postgres pool connections, clamped to `1`–`50` (default `10`). |
| `BETTER_AUTH_URL` | `https://<your-railway-domain>` | Usually unnecessary on Railway: [src/lib/auth.ts](src/lib/auth.ts) checks `BETTER_AUTH_URL` -> `RENDER_EXTERNAL_URL` -> `RAILWAY_PUBLIC_DOMAIN` (prepends `https://` if missing) -> `http://localhost:3000`. |
| `TRUSTED_ORIGINS` | `https://custom.example.com` | Comma-separated extra origins allowed by Better Auth and Socket.IO CORS in production. |
| `GITHUB_CLIENT_ID` | `<github-client-id>` | Enables GitHub OAuth only when paired with `GITHUB_CLIENT_SECRET`. Callback URL: `https://<your-railway-domain>/api/auth/callback/github`. |
| `GITHUB_CLIENT_SECRET` | `<github-client-secret>` | Pair with `GITHUB_CLIENT_ID`. |
| `GOOGLE_CLIENT_ID` | `<google-client-id>` | Enables Google OAuth only when paired with `GOOGLE_CLIENT_SECRET`. Callback URL: `https://<your-railway-domain>/api/auth/callback/google`. |
| `GOOGLE_CLIENT_SECRET` | `<google-client-secret>` | Pair with `GOOGLE_CLIENT_ID`. |
| `DB_PROVIDER` | `sqlite` | Force `postgres` or `sqlite`. Defaults to `postgres` when `DATABASE_URL` is set; throws in production if neither is set. |
| `SQLITE_PATH` | `/data/livecollab.sqlite` | Overrides SQLite file path (default: `$RAILWAY_VOLUME_MOUNT_PATH/livecollab.sqlite` if a Volume is attached, else `.data/livecollab.sqlite`). |
| `HOST` | *(leave unset)* | Overrides the bind address (for example, `0.0.0.0` for IPv4-only). Leave unset on Railway so Node binds dual-stack. |

- **Auto-detected platform variable:** Once you generate a public domain in Step 6, Railway injects `RAILWAY_PUBLIC_DOMAIN` automatically. Both [src/lib/auth.ts](src/lib/auth.ts) and [server.ts](server.ts) pick it up for auth `baseURL`, trusted origins, and Socket.IO CORS.
- **Object storage variables (not currently wired):** [src/lib/storage.ts](src/lib/storage.ts) supports `STORAGE_PROVIDER`, `LOCAL_STORAGE_DIR`, `S3_*`, and Railway Bucket variables (`BUCKET`, `REGION`, `ENDPOINT`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=false`, `S3_KEY_PREFIX`), but no route or component imports it yet. You can safely skip all storage variables today.

### Step 5: Set up PostgreSQL auth tables

Better Auth auto-migrates **only** SQLite (`ensureAuthSchema()` in [src/lib/auth.ts](src/lib/auth.ts) returns immediately when the database provider is `postgres`). This repo does not include `@better-auth/cli` or a migration npm script, so run Better Auth's built-in migrator (`better-auth/db/migration`) using the `tsx` dependency already installed in production.

> **Skip this step** if you chose `DB_PROVIDER=sqlite` (tables are created automatically on the first request to `/api/auth/*`).

Run the command **inside the Railway container after the initial deploy is running** (for example via `railway ssh` with the Railway CLI — the deploy succeeds before auth tables exist because `/api/health` does not query Postgres, and `DATABASE_URL`, `BETTER_AUTH_SECRET`, and the private `*.railway.internal` network are already available inside the container). Alternatively, run it locally with `BETTER_AUTH_SECRET`, your **public** PostgreSQL URL as `DATABASE_URL`, and `DATABASE_SSL=true` if TLS is required without `sslmode`. On Windows PowerShell, use `.\node_modules\.bin\tsx.cmd` instead of `./node_modules/.bin/tsx` (or prefer `railway ssh`).

**Optional — preview the SQL without modifying the database:**

```bash
./node_modules/.bin/tsx -e "import { getAuth } from './src/lib/auth'; import { closeDatabase } from './src/lib/db'; import { getMigrations } from 'better-auth/db/migration'; (async () => { try { const m = await getMigrations(getAuth().options); console.log(await m.compileMigrations()); } finally { await closeDatabase(); } })()"
```

**Apply the auth schema (`user`, `session`, `account`, `verification`):**

```bash
./node_modules/.bin/tsx -e "import { getAuth } from './src/lib/auth'; import { closeDatabase } from './src/lib/db'; import { getMigrations } from 'better-auth/db/migration'; (async () => { try { const m = await getMigrations(getAuth().options); await m.runMigrations(); console.log('Auth schema ready.'); } finally { await closeDatabase(); } })()"
```

*(Uses an async IIFE because `tsx -e` compiles in CJS mode. Run the `compileMigrations()` command first to inspect the generated PostgreSQL SQL before running `runMigrations()`.)*

### Step 6: Generate a public domain and verify

1. In your web service, go to **Settings** -> **Networking** -> **Public Networking** -> **Generate Domain**. If the service was already deployed before you generated the domain, redeploy so the container receives `RAILWAY_PUBLIC_DOMAIN` (which sets HTTPS auth `baseURL`, trusted origins, and Socket.IO CORS; secure cookies are toggled by `NODE_ENV === "production"` in [src/lib/auth.ts](src/lib/auth.ts)).
2. Verify the deployment:
   - **Health check:** Open `https://<your-railway-domain>/api/health` (or run `curl -i https://<your-railway-domain>/api/health`). Expect HTTP `200`, `Cache-Control: no-store`, and JSON containing `"status":"ok"`, `"uptime"`, `"timestamp"`, and `"rooms"`.
   - **Landing page:** Open `https://<your-railway-domain>/` and confirm styles and scripts load cleanly.
   - **Live Socket.IO sync:** Create or open a room (`/room/<roomId>`) in **two browser tabs**. Type in the editor and move your cursor in one tab; confirm the edit and presence cursor appear immediately in the other tab over `/socket.io`.
   - **Authentication:** Open `https://<your-railway-domain>/auth`, sign up with email/password (minimum 6 characters; email verification is disabled), sign out, and sign back in. If you configured Google or GitHub OAuth, test those buttons too.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **502 Bad Gateway** | App failed to start or bound the wrong port/host. | Check Railway deploy logs for `next.prepare()` errors or `EADDRINUSE`. Remove any hardcoded `PORT` or `HOST` env var. Confirm Start Command is `npm start` and Healthcheck Path is `/api/health`. (Keep-alive timeouts of `120s`/`125s` are already set in [server.ts](server.ts).) |
| **Build fails (missing Tailwind/PostCSS or `@types/*`)** | `NODE_ENV=production` caused `npm ci` to skip `devDependencies`. | Set Build Command to `npm ci --include=dev && npm run build`. |
| **DB connection or TLS/SSL error** | Invalid `DATABASE_URL`, missing TLS flag, or unreachable private URL. | On Railway, use `${{Postgres.DATABASE_URL}}` (same project). From outside Railway, use the public Postgres URL. For external Postgres requiring TLS without `sslmode` in the URL, set `DATABASE_SSL=true`. |
| **Auth origin / CSRF / cookie errors** | No public domain generated yet, mismatched `BETTER_AUTH_URL`, HTTP instead of HTTPS, or missing custom domain in `TRUSTED_ORIGINS`. | Generate a domain in **Settings** -> **Networking** -> **Public Networking** (and redeploy if already running) so `RAILWAY_PUBLIC_DOMAIN` is set. Use HTTPS (production sets `useSecureCookies: true`). Remove stale `BETTER_AUTH_URL` overrides or add custom domains to `TRUSTED_ORIGINS`. |
| **Auth 500 or missing table errors (`user`, `session`, `account`, `verification`)** | Fresh PostgreSQL database has not been migrated (`ensureAuthSchema()` only runs for SQLite). | Run the `runMigrations()` command in [Step 5](#step-5-set-up-postgresql-auth-tables). |
| **OAuth callback mismatch or button marked "awaiting keys"** | Callback URL mismatch or only one of `*_CLIENT_ID` / `*_CLIENT_SECRET` is set. | Set **both** ID and secret for a provider. Register the exact URL: `https://<your-railway-domain>/api/auth/callback/github` or `/api/auth/callback/google`. |
| **Socket.IO disconnects, CORS blocks, or rooms disappear** | Cross-origin mismatch or more than 1 replica running. | Keep **Replicas = 1** (room state is in memory inside [server.ts](server.ts)). Empty rooms auto-expire after 5 minutes. If connecting from another origin, add it to `TRUSTED_ORIGINS` (same-origin works automatically via `/socket.io`). |
| **Password reset emails never arrive** | `sendResetPassword` in [src/lib/auth.ts](src/lib/auth.ts) only logs links to the console in dev and is a silent no-op in production. | Expected until an email provider (e.g., Resend or SMTP) is wired into `sendResetPassword`. |

---

## Render (Secondary Workflow)

Use Render if you want a secondary host or Blueprint preview alongside Railway. This repo ships [render.yaml](render.yaml) ready for Render Web Services.

### Option A: Blueprint (`render.yaml`)

1. Push your branch to GitHub.
2. Go to [dashboard.render.com](https://dashboard.render.com/) -> **New +** -> **Blueprint**.
3. Connect the repository. [render.yaml](render.yaml) configures `plan: free`, `runtime: node`, `NODE_VERSION="22"`, `NODE_ENV=production`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npm start`, `healthCheckPath: /api/health`, auto-generated `BETTER_AUTH_SECRET`, and prompts for `DATABASE_URL` plus optional `DATABASE_SSL`, `BETTER_AUTH_URL`, `TRUSTED_ORIGINS`, and OAuth credentials.

### Option B: Manual Web Service

| Setting | Value |
| :--- | :--- |
| **Runtime** | `Node` |
| **Build Command** | `npm ci --include=dev && npm run build` |
| **Start Command** | `npm start` |
| **Health Check Path** | `/api/health` |

Set the same environment variables as [Step 4](#step-4-set-environment-variables), plus `NODE_VERSION=22`:

- Keep `--include=dev` in the build command because `NODE_ENV=production` is set.
- `BETTER_AUTH_URL` is optional: [src/lib/auth.ts](src/lib/auth.ts) and [server.ts](server.ts) automatically detect Render's `RENDER_EXTERNAL_URL`.
- Register OAuth callbacks as `https://<your-service>.onrender.com/api/auth/callback/github` and `/api/auth/callback/google`.
- If you use **Render's free PostgreSQL**, note that it **expires after 30 days** — prefer a persistent external Postgres (Neon, Supabase, or Railway) or a paid database for anything long-lived.
- Run [Step 5](#step-5-set-up-postgresql-auth-tables) against the Render-linked Postgres database before serving auth traffic.
