<div align="center">
  <img src="public/Livecollab.svg" alt="LiveCollab logo" width="56" height="56" />
  <h1>LiveCollab</h1>
  <p>A real-time collaborative code editor, whiteboard, and workspace powered by Next.js, Socket.IO, and Better Auth.</p>

  <p>
    <img src="https://img.shields.io/badge/version-0.6.4-4f46e5" alt="Version 0.6.4" />
    <img src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socket.io&logoColor=white" alt="Socket.IO 4.8" />
    <img src="https://img.shields.io/badge/Better%20Auth-1.7-18181b" alt="Better Auth 1.7" />
    <img src="https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white" alt="Vitest 5" />
  </p>

  <p>
    <a href="https://livecollab-production.up.railway.app">Live Demo</a> ·
    <a href="#features">Features</a> ·
    <a href="#tech-stack">Tech Stack</a> ·
    <a href="#architecture">Architecture</a> ·
    <a href="#getting-started">Getting Started</a> ·
    <a href="#scripts">Scripts</a> ·
    <a href="#deployment">Deployment</a> ·
    <a href="#screenshots">Screenshots</a>
  </p>
</div>

---

## Overview

LiveCollab lets developers spin up shareable rooms to edit code together in real time, sketch ideas on a shared whiteboard, chat, and run snippets directly in the browser. It pairs a custom Node.js HTTP server (`server.ts`) for stateful WebSockets with PostgreSQL-backed authentication and a role-based admin dashboard.

---

## Features

- **Real-time collaboration** — Instant room creation and joining (`/room/[roomId]`) with synchronized code edits, live cursors, text selections, active user presence, and file create/delete events over Socket.IO.
- **Monaco Editor & execution** — VS Code-powered editing with syntax highlighting and remote code execution for **JavaScript**, **Python**, **Java**, and **C++** via the Piston API.
- **Shared whiteboard & room chat** — Collaborative HTML5 Canvas drawing (`draw-line`, `clear-board`) alongside real-time room messaging.
- **File & folder workspace** — Multi-file explorer tree synced across room participants.
- **Authentication & admin access** — Email/password sign-up and sign-in, password reset flow, optional **Google** and **GitHub** OAuth, and a protected admin dashboard (`/admin`) powered by Better Auth and PostgreSQL.
- **Theming** — App-wide Night/Day theme toggle plus editor themes (Dark, VS Light, High Contrast).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, MUI |
| Editor & UI | `@monaco-editor/react`, Lucide Icons, JSZip / FileSaver |
| Real-time Server | Custom Node.js HTTP server (`server.ts`), Socket.IO 4.8 |
| Authentication | Better Auth 1.7 (email/password, OAuth, admin & bearer plugins) |
| Database | PostgreSQL (`pg`) |
| Code Execution | Piston API (`axios`) |
| Testing | Vitest 5, React Testing Library, `jsdom` |

---

## Architecture

```mermaid
graph LR
    Client[Browser Client]
    subgraph Server["Custom Node Server (server.ts)"]
        Next[Next.js App Router & API Routes]
        IO[Socket.IO Server]
        Rooms[(In-Memory Room Map)]
    end
    PG[(PostgreSQL)]
    Piston[Piston API]

    Client -->|HTTP / Auth| Next
    Client <-->|WebSocket| IO
    IO <--> Rooms
    Next <--> PG
    Client -->|Run Code| Piston
```

- **Custom server (`server.ts`)** wraps Next.js and Socket.IO on a single HTTP server so rooms can maintain persistent WebSocket connections. If the default port (`3000`) is busy and `PORT` is unset, it automatically increments to the next port.
- **In-memory room state** keeps live files, active users, and cursor/selection broadcasts fast without database writes on every keystroke.
- **PostgreSQL + Better Auth** (`src/lib/db.ts`, `src/lib/auth.ts`) stores user accounts, sessions, and roles. Password-reset emails are logged to the server terminal in development.

---

## Getting Started

### Prerequisites

- **Node.js** `22+` recommended (`package.json` declares `>=20`; Vitest 5 peer types expect Node 22+ or 24+)
- **PostgreSQL** database (required for authentication and `/admin`)

### 1. Clone and install

```bash
git clone https://github.com/0xqubit5/LiveCollab.git
cd LiveCollab
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
| :--- | :---: | :--- |
| `BETTER_AUTH_SECRET` | Yes | Random 32+ character secret (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | Yes | App base URL (e.g., `http://localhost:3000`) |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | No | Enables GitHub OAuth (`/api/auth/callback/github`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | No | Enables Google OAuth (`/api/auth/callback/google`) |
| `TRUSTED_ORIGINS` | No | Comma-separated extra allowed origins for production |

### 3. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the custom Next.js + Socket.IO server in development mode |
| `npm run build` | Builds the Next.js production bundle |
| `npm start` | Starts the custom server in production mode |
| `npm run lint` | Runs ESLint via `next lint` |
| `npm test` | Runs Vitest once (`vitest run`) — safe for CI |
| `npm run test:watch` | Runs Vitest in interactive watch mode |

---

## Project Structure

```text
LiveCollab/
├── server.ts                  # Custom HTTP server combining Next.js & Socket.IO
├── vitest.config.ts           # Vitest configuration (jsdom, @/ alias)
├── vitest.setup.ts            # Testing Library cleanup & browser mocks
├── DEPLOY.md                  # Persistent hosting deployment guide
├── .env.example               # Environment variable template
└── src/
    ├── app/
    │   ├── admin/             # Role-protected admin dashboard
    │   ├── api/auth/[...all]/ # Better Auth route handler
    │   ├── auth/              # Sign in, sign up, and password reset pages
    │   └── room/[roomId]/     # Collaborative coding & whiteboard room
    ├── components/            # Editor, sidebar, chat, whiteboard, auth & admin UI
    ├── hooks/useSocket.ts     # Socket.IO client hook
    └── lib/                   # Auth config, DB pool, Piston client & utilities
```

---

## Deployment

Because LiveCollab relies on a stateful custom server (`server.ts`) for Socket.IO WebSockets, deploy it to a **persistent Node.js host** such as **Render** or **Railway** rather than serverless-only platforms.

**Live deployment:** [https://livecollab-production.up.railway.app](https://livecollab-production.up.railway.app)

```bash
npm install && npm run build
npm start
```

Configure `NODE_ENV=production`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://livecollab-production.up.railway.app`, and any optional OAuth keys in your host's environment settings. See [DEPLOY.md](DEPLOY.md) for step-by-step instructions.

---

## Screenshots

<p align="center">
  <img src="public/Images/Screenshot%202026-08-15%20053729.png" alt="LiveCollab landing and interface" width="100%" />
</p>
<p align="center">
  <img src="public/Images/Screenshot%202026-08-15%20053434.png" alt="LiveCollab collaborative code editor" width="100%" />
</p>
<p align="center">
  <img src="public/Images/Screenshot%202026-08-15%20053604.png" alt="LiveCollab workspace view" width="100%" />
</p>

---

## Author

**Rakesh** — [GitHub](https://github.com/0xqubit5) · [LinkedIn](https://www.linkedin.com/in/rakesh-712923324/)
