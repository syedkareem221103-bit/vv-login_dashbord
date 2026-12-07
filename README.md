# Routezy — Modern, Smart Traveling

Routezy is a full-stack bus ticket booking, live GPS tracking, and notification application built with React, TypeScript, Bun, Express, and MongoDB. It retains the existing MongoDB user records, expiring sessions, HttpOnly cookie authentication, and CSRF validation.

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
│   ├── scripts/
│   └── tests/
├── frontend/
│   ├── public/
│   │   ├── routezy-icon.svg
│   │   └── site.webmanifest
│   ├── src/
│   │   ├── AuthPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── components/
│   │   │   └── RoutezyLogo.tsx
│   │   ├── BusSearchView.tsx
│   │   ├── MyTicketsView.tsx
│   │   ├── LiveTrackingView.tsx
│   │   ├── DriverConsoleView.tsx
│   │   └── AdminPanelView.tsx
│   │   ├── style.css
│   ├── index.html
│   └── vite.config.ts
├── shared/
│   └── types.ts
├── .env.example
├── package.json
└── bun.lock
```

`backend/models/Session.ts` stores expiring server-side sessions. `Activity.ts` and `Notification.ts` store account and trip events. `Bus.ts`, `Route.ts`, and `Booking.ts` support fleet management and ticketing. User roles are `passenger`, `driver`, and `admin`; new accounts default to passenger. The existing user collection and credentials are reused.

The public About and Contact pages are available at `/about` and `/contact`. Administrators can edit their text, usage steps, and support contact details in the dashboard's Admin Panel. Contact details are intentionally blank until an administrator provides the official information.

Routezy's inline SVG logo is in `frontend/src/components/RoutezyLogo.tsx`. To use the optional PNG, import `frontend/src/assets/routezy-logo.png` and pass its URL as the component's `imageSrc` prop; the PNG is not included in the app bundle unless used. The SVG app icon and web manifest are in `frontend/public/`.

## Requirements

- Bun
- A MongoDB Atlas cluster or another MongoDB connection

## Configure MongoDB

Copy `.env.example` to `.env` in the project root and set `MONGODB_URI` to your database connection string. Keep `.env` private. Add only your current public IP to Atlas Network Access; avoid `0.0.0.0/0`.

The backend reads `MONGODB_URI`, `PORT` (default `3000`), `NODE_ENV`, and optionally `FRONTEND_ORIGIN` (comma-separated allowed frontend origins) from the root environment. Set `ADMIN_SIGNUP_CODE` to a long, unique invite code before using Admin sign-up; admin registration is disabled when it is unset. Do not use a public or committed value for this secret. In production, deploy behind HTTPS so session cookies can use the `Secure` attribute. Atomic booking uses MongoDB transactions, so use Atlas or a MongoDB replica set.

### SMS notifications

Signup collects an international-format phone number for passengers and admins. Users can opt in to transactional SMS for account confirmation, seat bookings, trip starts, and scheduled stop-arrival alerts. To enable delivery, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` in the private root `.env` file. The sender must be enabled for your Twilio account; trial accounts can only message verified recipient numbers. Phone numbers are normalized to E.164 format, and SMS is sent only when the user has opted in. Without Twilio configuration, in-app notifications continue to work and SMS delivery is skipped with a server warning.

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

Open the Vite frontend at `http://routezy.duckdns.org:5173`. Its `/api` and `/socket.io` requests are proxied to the Express backend at `http://routezy.duckdns.org:3000`.

### Production-style local run

```bash
bun start
```

This builds the React frontend, connects to MongoDB, and serves the frontend and API from `http://routezy.duckdns.org:3000`.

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
| `bun run --cwd backend seed` | Upsert sample buses and Bengaluru–Mysuru routes |
| `bun run --cwd backend set-role <email> <role>` | Set an account role for local testing |

## Authentication and API

Passwords are hashed with Bun's Argon2 implementation. Login creates a random session token; only its hash is stored in MongoDB. The browser receives the token as an HttpOnly, SameSite=Lax cookie. Private account operations use the authenticated session, and changes require the session CSRF token. User responses never include password hashes.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/signup` | Create an account |
| `POST` | `/api/admin/signup` | Create an administrator account using `ADMIN_SIGNUP_CODE` |
| `POST` | `/api/login` | Authenticate and start a session |
| `GET` | `/api/me` | Load the current account and CSRF token |
| `POST` | `/api/logout` | Revoke the current session |
| `PUT` | `/api/account` | Update profile details |
| `PATCH` | `/api/account/password` | Change password and revoke other sessions |
| `DELETE` | `/api/account` | Delete the authenticated account |
| `GET` | `/api/activity` | Load recent account activity |
| `GET` | `/api/notifications` | Load account notifications |
| `PATCH` | `/api/notifications/:id/read` | Mark an owned notification as read |
| `GET` | `/api/routes/search?from=&to=&date=` | Search routes and date-specific seat availability |
| `POST` | `/api/bookings` | Reserve seats (session auth and CSRF required) |
| `GET` | `/api/bookings/my` | Load the current user's tickets |
| `POST` | `/api/bookings/verify` | Verify a ticket code and mark it boarded |
| `PATCH` | `/api/bookings/:id/verify` | Verify using booking ID and ticket code |
| `GET` | `/api/driver/routes?date=YYYY-MM-DD` | List routes assigned to a driver and booking counts |
| `GET` | `/api/admin/overview` | List buses, routes, and users |
| `POST` | `/api/buses`, `/api/routes` | Create fleet buses and routes (admin + CSRF) |
| `PATCH` | `/api/admin/users/:id/role` | Change a user's role (admin + CSRF) |
| `PATCH` | `/api/admin/buses/:id/driver` | Assign or unassign a driver (admin + CSRF) |

## Booking, tracking, and role testing

1. Start MongoDB and the app using the development commands above. Seed sample buses and routes:

   ```bash
   bun run --cwd backend seed
   ```

2. Create an account in the browser, then promote it for initial setup (replace the email):

   ```bash
   bun run --cwd backend set-role admin@example.com admin
   ```

   Sign in again or reload the dashboard. The Admin panel can subsequently change roles. Create a second account and set it to `driver` through the Admin panel or CLI:

   ```bash
   bun run --cwd backend set-role driver@example.com driver
   ```

3. As the admin, open **Admin panel**. Create a bus and assign the driver account, then create a route with its stops, coordinates, times, fare, and bus. You can also assign a driver to a seeded bus in the **Buses & drivers** table.

4. In a separate browser profile, sign in as the driver and open **Driver console**. Select the assigned route/date and start GPS broadcasting. For laptop testing, use **Simulate Route Movement**; it emits interpolated positions along the route every 2.5 seconds. Camera QR scanning uses the browser `BarcodeDetector` API when available; manual ticket-code entry is always available.

5. In another browser profile, sign in as a passenger. Use **Search buses** and the Bengaluru–Mysuru quick route, choose available seat(s), then enter one lead passenger record for the booking: name, exact age, gender, and optional accessibility assistance. Do not enter medical details in the assistance note. Confirm the booking; **My tickets** shows the passenger details, QR ticket, and a **Track live bus** button. Keep the driver console running to see the marker move and receive trip/proximity notifications. Verify the ticket from the driver console; the result displays the lead passenger, age, assistance needs, and seats, and changes the booking to `boarded`.

Mutating booking, role, bus, and route requests keep the existing request marker and CSRF-token checks. Socket.IO authenticates with the existing session cookie; drivers must be assigned to the bus for the selected route. For non-default frontend origins, set `FRONTEND_ORIGIN` in the root `.env`.

Run the project checks with:

```bash
bun run typecheck
bun run build
bun test
git diff --check
```

The React routes are `/` and `/dashboard`; `/dashboard.html` is retained as a compatibility route.

## MongoDB connection troubleshooting

For `Client network socket disconnected before secure TLS connection was established`, verify the connection string and Atlas IP access list, then retry from a stable network. DNS, firewall, or Atlas connectivity can fail temporarily. Never paste the connection string or its password into support chats.
# vv-login_dashbord
