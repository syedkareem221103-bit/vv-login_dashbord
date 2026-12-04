# SYED_WED

SYED_WED is a full-stack account dashboard with a React and TypeScript frontend and a Bun, Express, TypeScript, and MongoDB backend. It retains the existing MongoDB user records and authentication API while separating the two applications into workspaces.

## Project layout

```text
.
├── backend/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── AuthPage.tsx
│   │   ├── DashboardPage.tsx
│   │   └── style.css
│   ├── index.html
│   └── vite.config.ts
├── shared/
│   └── types.ts
├── .env.example
├── package.json
└── bun.lock
```

`backend/models/Session.ts` stores expiring server-side sessions. `Activity.ts` and `Notification.ts` store dashboard activity and notifications. The existing user collection and credentials are reused; the conversion does not replace or reset the database.

## Requirements

- Bun
- A MongoDB Atlas cluster or another MongoDB connection

## Configure MongoDB

Copy `.env.example` to `.env` in the project root and set `MONGODB_URI` to your database connection string. Keep `.env` private. Add only your current public IP to Atlas Network Access; avoid `0.0.0.0/0`.

The backend reads `MONGODB_URI`, `PORT` (default `3000`), and `NODE_ENV` from the root environment. In production, deploy behind HTTPS so session cookies can use the `Secure` attribute.

## Install and run

Install workspace dependencies from the project root:

```bash
bun install
```

### Development

Run these in two terminals from the project root:

```bash
bun run dev:backend
```

```bash
bun run dev:frontend
```

Open the Vite frontend at `http://localhost:5173`. Its `/api` requests are proxied to the Express backend at `http://localhost:3000`.

### Production-style local run

```bash
bun start
```

This builds the React frontend, connects to MongoDB, and serves the frontend and API from `http://localhost:3000`.

## Useful commands

| Command | Purpose |
|---|---|
| `bun install` | Install backend and frontend workspace dependencies |
| `bun run dev:backend` | Start the API with Bun watch mode |
| `bun run dev:frontend` | Start the Vite development server |
| `bun run build` | Typecheck and build the React frontend |
| `bun run typecheck` | Typecheck backend and frontend |
| `bun test` | Run backend session helper tests |
| `bun start` | Build frontend and start the full application |

## Authentication and API

Passwords are hashed with Bun's Argon2 implementation. Login creates a random session token; only its hash is stored in MongoDB. The browser receives the token as an HttpOnly, SameSite=Lax cookie. Private account operations use the authenticated session, and changes require the session CSRF token. User responses never include password hashes.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/signup` | Create an account |
| `POST` | `/api/login` | Authenticate and start a session |
| `GET` | `/api/me` | Load the current account and CSRF token |
| `POST` | `/api/logout` | Revoke the current session |
| `PUT` | `/api/account` | Update profile details |
| `PATCH` | `/api/account/password` | Change password and revoke other sessions |
| `DELETE` | `/api/account` | Delete the authenticated account |
| `GET` | `/api/activity` | Load recent account activity |
| `GET` | `/api/notifications` | Load account notifications |
| `PATCH` | `/api/notifications/:id/read` | Mark an owned notification as read |

The React routes are `/` and `/dashboard`; `/dashboard.html` is retained as a compatibility route.

## MongoDB connection troubleshooting

For `Client network socket disconnected before secure TLS connection was established`, verify the connection string and Atlas IP access list, then retry from a stable network. DNS, firewall, or Atlas connectivity can fail temporarily. Never paste the connection string or its password into support chats.
# vv-login_dashbord
