# RoktoSetu — Server (Backend API)

**Connecting Lives. Inspiring Hope.**

Express + MongoDB API for the RoktoSetu blood donation platform.

## Live URLs
- Backend API: _to be added after deployment_
- Frontend (Vercel): _to be added after deployment_
- GitHub (server): _to be added after repository is pushed_
- GitHub (client): _to be added after repository is pushed_

> These URLs are filled in only after a real deployment/push; nothing is pre-filled with placeholder domains.

## Features
- Express modular API with strict BetterAuth JWT verification (signature, `exp`, `iss`, `aud` via JWKS), role authorization (admin / donor / volunteer) loaded from the database, blocked-user rejection, and ownership checks
- `GET /api/me` stays readable for blocked users so the frontend can show the blocked state; all other protected endpoints reject blocked users with 403
- Donation requests: create (requester identity taken from the authenticated user, status forced to `pending`, duplicate open requests rejected), list mine with pagination/status filter, recent 3, admin/volunteer list of all requests, view, edit/delete (owner or admin only), atomic accept (`pending → inprogress`, self-accept forbidden, conflicting/double accept rejected with 409), status updates (`done`/`canceled` from `inprogress`) with role and ownership checks
- Public pending requests list (`GET /api/public/requests`) and featured requests (`GET /api/public/requests/featured`), exposing only non-sensitive summary fields
- Public donor search (`GET /api/donors/search`): active, eligible donors only, blood group/district/upazila filters; contact email returned only to authenticated viewers; never exposes passwords, tokens or private fields
- Admin user management: paginated list with role/status filters, block/unblock (blocking deletes the user's BetterAuth sessions for immediate logout), promote Donor → Volunteer and Donor/Volunteer → Admin; self-actions rejected; unblock required before role changes
- Profile update (`PATCH /api/me`) for active users: name, avatar URL, blood group, district, upazila only; email, role and status are never accepted
- Dashboard statistics for admins/volunteers (users, donors, funding, requests, status counts), donors (own request counts) and public homepage stats
- Funding: verified contributions list and total, Stripe Checkout session creation, Stripe webhook (signature verified) and server-side session verification; only paid sessions are recorded, idempotent by Stripe session ID
- ImgBB image upload (API key server-side only, type/size limits)
- AI chatbot (`POST /api/chat`): uses Gemini or OpenAI when a key is configured, otherwise (or on provider failure) answers from a curated general-information FAQ fallback; always returns a medical disclaimer
- Contact form storage and JSON 404/error handling; CORS restricted to configured origins

## Project structure
The backend follows a layered modular architecture. Routes only wire endpoints to middleware and controllers; business rules live in services, and database access lives in models.

```
server/
├── server.js                 # App bootstrap: env warnings, CORS, JSON, route mounting, graceful shutdown
├── scripts/
│   └── check-syntax.js       # `npm run check`: syntax-checks server.js and every src/**/*.js module
└── src/
    ├── config/
    │   ├── env.js            # dotenv, PORT, auth issuer URL, allowed CORS origins, env warnings
    │   ├── db.js             # Mongo client, collections (users/user/session/requests/funding/contacts) and indexes
    │   └── stripe.js         # Stripe client, webhook secret, frontend origin helper
    ├── routes/               # Express routers — endpoint definitions only
    │   ├── users.js          # /me, /donors/search, /admin/users*
    │   ├── donations.js      # /public/requests*, /donation-requests*
    │   ├── funding.js        # /funding* (raw-body webhook first)
    │   ├── stats.js          # /dashboard/stats, /public/stats
    │   ├── contact.js        # /contact
    │   ├── upload.js         # /upload/image
    │   └── chat.js           # /chat
    ├── controllers/          # HTTP request/response handling, serialization, status codes, error mapping
    │   ├── userController.js
    │   ├── donationController.js
    │   ├── fundingController.js
    │   ├── statsController.js
    │   ├── contactController.js
    │   ├── uploadController.js
    │   └── chatController.js
    ├── services/             # Business logic and external API integrations
    │   ├── userService.js    # BetterAuth sync, profile, donor search, admin user actions
    │   ├── donationService.js# Duplicate guard, ownership/role rules, atomic accept/status transitions
    │   ├── fundingService.js # Stripe checkout, session verification, idempotent webhook recording
    │   ├── statsService.js   # Role-aware dashboard and public aggregates
    │   ├── contactService.js
    │   ├── uploadService.js  # ImgBB integration (server-side key)
    │   └── chatService.js    # Gemini/OpenAI integration + curated FAQ fallback
    ├── models/               # MongoDB collection queries (pure data access)
    │   ├── userModel.js
    │   ├── donationModel.js
    │   ├── fundingModel.js
    │   └── contactModel.js
    ├── middlewares/
    │   ├── auth.js           # JWT/JWKS verification, DB-backed role/status authorization
    │   ├── upload.js         # Multer memory upload (type/size limits)
    │   └── errorHandler.js   # JSON 404 and final error boundary
    ├── validators/           # Pure request-validation helpers (exact API messages preserved)
    │   ├── common.js
    │   ├── userValidator.js
    │   ├── donationValidator.js
    │   ├── fundingValidator.js
    │   ├── chatValidator.js
    │   ├── contactValidator.js
    │   └── uploadValidator.js
    ├── utils.js              # Shared ApiError, response helpers, pagination, public serializers, constants
    └── make-admin.js         # CLI: promote a registered user to admin
```

Request flow: `route → middleware (auth/upload) → controller → service → model → config/db`. Expected errors are thrown as `ApiError` by services/validators and converted by controllers to the original JSON error shape; unexpected errors fall back to the route-specific 500/502 message.

## Tech stack & packages
- Node.js ≥ 20, Express 5, MongoDB driver, `jose` (JWT/JWKS), `stripe`, `multer` (ImgBB), `cors`, `dotenv`

## Installation
```bash
npm install
cp .env.example .env       # fill values (see below)
npm start                  # http://localhost:5000
npm run check              # syntax-check all modules
```

## Environment variables (`.env`, gitignored — never commit secrets)
| Variable | Purpose |
|---|---|
| `PORT` | Server port (default 5000) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `DB_NAME` | `roktoSetu` |
| `BETTER_AUTH_SECRET` | Must match the client |
| `BETTER_AUTH_URL` | Client origin that mints JWTs (trusted issuer/audience), e.g. `http://localhost:3000` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe keys (use test mode keys until live) |
| `IMGBB_API_KEY` | ImgBB avatar uploads |
| `GEMINI_API_KEY` **or** `OPENAI_API_KEY` | Optional AI chatbot provider key (curated FAQ fallback is used when unset) |
| `CLIENT_ORIGIN` | Comma-separated allowed frontend origins (CORS) |

## Admin creation
```bash
npm run make-admin -- admin@example.com
```
The user must have registered/logged in once so the account exists, then re-run the command.

## API overview
| Method | Route | Auth |
|---|---|---|
| GET | `/api/health`, `/api/public/stats`, `/api/public/requests`, `/api/public/requests/featured`, `/api/funding` | public |
| GET | `/api/donors/search?bloodGroup=&district=&upazila=` | public (optional JWT: adds contact email) |
| POST | `/api/contact` | public |
| POST | `/api/upload/image` | public multipart (type/size limits) |
| GET | `/api/me` | JWT (blocked users allowed, read-only profile) |
| PATCH | `/api/me` | JWT + active user |
| POST | `/api/donation-requests` | JWT + active user (status forced `pending`) |
| GET | `/api/donation-requests/mine`, `/api/donation-requests/mine/recent` | JWT (own requests) |
| GET | `/api/donation-requests` | JWT (donors: pending; admin/volunteer: all) |
| GET | `/api/donation-requests/:id` | JWT (pending or owner/donor/admin/volunteer) |
| PUT / DELETE | `/api/donation-requests/:id` | JWT + active owner or admin (volunteers forbidden) |
| POST | `/api/donation-requests/:id/accept` | JWT + active donor (atomic `pending → inprogress`, self-accept forbidden) |
| PATCH | `/api/donation-requests/:id/status` | JWT + active owner/donor/admin/volunteer (`inprogress → done/canceled`) |
| GET | `/api/dashboard/stats` | JWT (role-aware statistics) |
| GET | `/api/admin/users?role=&status=&page=&limit=` | admin |
| POST | `/api/admin/users/:id/block`, `/unblock`, `/promote` | admin (self-action rejected) |
| POST | `/api/funding/create-checkout-session`, `/api/funding/verify-session` | JWT + active user |
| POST | `/api/funding/webhook` | Stripe signature |
| POST | `/api/chat` | JWT (Gemini/OpenAI when configured, else curated FAQ fallback) |

## Database collections
`user`, `session`, `account`, `verification`, `jwks` (BetterAuth) and `users` (app profiles/roles/status), `donationRequests`, `funding`, `contacts`.

## Deployment
Deploy on any Node host (Render blueprint in `render.yaml`): set env vars, register the Stripe webhook endpoint `POST /api/funding/webhook`, and add the frontend origin to `CLIENT_ORIGIN`. Database: MongoDB Atlas.
