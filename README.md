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
- AI chatbot (RoktoSetu AI) using the official `@google/genai` SDK with the configured Gemma model (`GEMINI_AI_MODEL`): bilingual English/Bengali answers with a blood-donation system instruction, medical-safety rules, JWT-protected `POST /api/chat` (nonstreaming) and `POST /api/chat/stream` (Server-Sent Events progressive output with cancellation), client-supplied bounded conversation history (last 20 turns, isolated per logged-in user, not stored server-side), per-user rate limit and concurrency cap, and a clearly marked curated FAQ fallback (`source: "curated-faq"`) whenever the AI provider is not configured or temporarily unavailable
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
    │   ├── stripe.js         # Stripe client, webhook secret, frontend origin helper
    │   └── ai.js             # Lazy server-only GoogleGenAI client, model/config/content builders
    ├── constants/
    │   └── chatbot.js        # RoktoSetu AI system instruction, limits, timeouts, fallback notices, disclaimer
    ├── routes/               # Express routers — endpoint definitions only
    │   ├── users.js          # /me, /donors/search, /admin/users*
    │   ├── donations.js      # /public/requests*, /donation-requests*
    │   ├── funding.js        # /funding* (raw-body webhook first)
    │   ├── stats.js          # /dashboard/stats, /public/stats
    │   ├── contact.js        # /contact
    │   ├── upload.js         # /upload/image
    │   └── chat.js           # POST /chat, POST /chat/stream (JWT + per-user limits)
    ├── controllers/          # HTTP request/response handling, serialization, status codes, error mapping
    │   ├── userController.js
    │   ├── donationController.js
    │   ├── fundingController.js
    │   ├── statsController.js
    │   ├── contactController.js
    │   ├── uploadController.js
    │   └── chatController.js # JSON reply + SSE stream lifecycle (validation, headers, heartbeat, abort)
    ├── services/             # Business logic and external API integrations
    │   ├── userService.js    # BetterAuth sync, profile, donor search, admin user actions
    │   ├── donationService.js# Duplicate guard, ownership/role rules, atomic accept/status transitions
    │   ├── fundingService.js # Stripe checkout, session verification, idempotent webhook recording
    │   ├── statsService.js   # Role-aware dashboard and public aggregates
    │   ├── contactService.js
    │   ├── uploadService.js  # ImgBB integration (server-side key)
    │   ├── chatService.js    # @google/genai generateContent / generateContentStream, retries, abort, error classification
    │   └── chatFallback.js   # Bilingual curated FAQ fallback (used only when AI is unavailable)
    ├── models/               # MongoDB collection queries (pure data access)
    │   ├── userModel.js
    │   ├── donationModel.js
    │   ├── fundingModel.js
    │   └── contactModel.js
    ├── middlewares/
    │   ├── auth.js           # JWT/JWKS verification, DB-backed role/status authorization
    │   ├── upload.js         # Multer memory upload (type/size limits)
    │   ├── chatRateLimit.js  # Per-user sliding-window rate limit + max 3 simultaneous AI requests
    │   └── errorHandler.js   # JSON 404 and final error boundary
    ├── validators/           # Pure request-validation helpers (exact API messages preserved)
    │   ├── common.js
    │   ├── userValidator.js
    │   ├── donationValidator.js
    │   ├── fundingValidator.js
    │   ├── chatValidator.js  # Role/content/length validation, history + total-char caps, alternation
    │   ├── contactValidator.js
    │   └── uploadValidator.js
    ├── utils.js              # Shared ApiError, response helpers, pagination, public serializers, constants
    └── make-admin.js         # CLI: promote a registered user to admin
```

Request flow: `route → middleware (auth/upload) → controller → service → model → config/db`. Expected errors are thrown as `ApiError` by services/validators and converted by controllers to the original JSON error shape; unexpected errors fall back to the route-specific 500/502 message.

## Tech stack & packages
- Node.js ≥ 20, Express 5, MongoDB driver, `jose` (JWT/JWKS), `stripe`, `multer` (ImgBB), `cors`, `dotenv`, `@google/genai` (official Google GenAI JavaScript SDK)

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
| `GEMINI_API_KEY` | Server-only API key for the Google GenAI SDK. Never expose via `NEXT_PUBLIC_*`, API responses, logs or git; if unset the chatbot serves the curated FAQ fallback |
| `GEMINI_AI_MODEL` | Server-only model ID sent to `ai.models.generateContent` / `generateContentStream`, e.g. `gemma-4-26b-a4b-it`. Must be a model the key can access; if unset/unavailable the chatbot falls back to curated FAQ |
| `CLIENT_ORIGIN` | Comma-separated allowed frontend origins (CORS) |
| `RESEND_API_KEY`, `REMINDER_FROM_EMAIL` | Donation-day reminder emails via Resend (unset = dry-run: candidates reported, nothing sent or marked) |
| `CRON_SECRET` | Bearer secret for `GET/POST /api/cron/donation-reminders` (endpoint disabled with 503 until set); Vercel Cron hits it daily at 02:00 UTC (08:00 Asia/Dhaka) via the client proxy route |
| `BETTER_AUTH_TRUSTED_ORIGINS` | (Client-side auth config; server trusts `BETTER_AUTH_URL` as issuer) |

## Chatbot module (RoktoSetu AI)
- **SDK / API**: official `@google/genai` (`^3.12.0`), text generation via `ai.models.generateContent` and streaming via `ai.models.generateContentStream`, using `config.systemInstruction`, `contents` roles `user`/`model`, minimal thinking config, `maxOutputTokens: 900` and a 45 s request timeout. No raw REST/`fetch` calls and no hardcoded keys or model IDs.
- **Endpoints** (both require a valid BetterAuth JWT; rate limits are per user):
  - `POST /api/chat` → JSON `{ success, reply, source, disclaimer, notice?, fallback? }`. `source` is `"ai"` for genuine model output or `"curated-faq"` for fallback output.
  - `POST /api/chat/stream` → `text/event-stream` (`Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `: ping` heartbeat every 15 s). Events: `meta` (`{ disclaimer }`), `chunk` (`{ text }`, progressive provider deltas), `fallback` (`{ reply, source: "curated-faq", notice, disclaimer, fallback: true }`), `done` (`{ source, disclaimer, fallback, notice }`), `error` (`{ message }`, only for a mid-stream provider failure after chunks were sent). Client disconnect aborts the provider request through an `AbortController`.
- **Fallback behaviour**: fallback is used when `GEMINI_API_KEY`/`GEMINI_AI_MODEL` is missing, or when the provider fails before any text is available. Fallback responses are never streamed in simulated chunks and always carry `source: "curated-faq"` plus a notice such as “AI assistance is temporarily unavailable. Here is some general blood donation information.” Provider failures are logged server-side with the API key redacted; raw provider errors are never returned to clients.
- **Retries**: temporary provider errors (HTTP 429/5xx, network errors/overload) are retried up to two times with short backoff (0.6 s, 1.6 s) before any chunk is emitted. Invalid request (400), invalid credentials (401/403), unsupported model (404), timeouts and empty responses are not retried.
- **Validation & limits** (`src/validators/chatValidator.js`, `src/middlewares/chatRateLimit.js`): `messages` must be a non-empty array of `{ role: "user" | "assistant", content: string }` ending with a user message; each message ≤ 2000 chars (400 otherwise); at most the last 20 messages and 16,000 total chars are forwarded; consecutive same-role turns are merged and turns alternate `user`/`assistant`. Rate limit: 30 requests per user per 60 s sliding window and max 3 concurrent requests (HTTP 429 with `Retry-After`).
- **Privacy**: conversation history is held in the browser and sent with each request; the server does not persist chat messages in MongoDB.
- **Hosting / streaming**: SSE needs a Node host that does not buffer responses (headers above are set for Nginx/Cloudflare-style proxies; disable response buffering/compression for `/api/chat/stream` if the platform allows it, and keep the proxy read timeout above the 45 s provider timeout). If streaming is blocked by a proxy or the host, the client automatically keeps the reliable nonstreaming `POST /api/chat` mode (also usable directly).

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
| GET | `/api/donation-requests/accepted?status=inprogress\|done\|canceled` | JWT (donations accepted by caller; includes cancelled via history) |
| POST | `/api/donation-requests/:id/reopen` | JWT + active owner or admin (`canceled → pending`; history preserved) |
| GET | `/api/donation-requests/:id/contact` | JWT: assigned donor while `inprogress`, requester, or admin only |
| GET/POST | `/api/cron/donation-reminders` | `CRON_SECRET` bearer (daily 08:00 Asia/Dhaka reminder run; dry-run until Resend configured) |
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
| POST | `/api/chat` | JWT + per-user rate/concurrency limit (AI answer or curated FAQ fallback) |
| POST | `/api/chat/stream` | JWT + per-user rate/concurrency limit (SSE streaming AI answer; fallback as `fallback` event) |

## Pagination (listing endpoints)
`GET /api/public/requests`, `/api/donation-requests/mine`, `/api/donation-requests/accepted`, `/api/donation-requests`, `/api/admin/users` accept `?page=&limit=` with **limit ∈ {5, 10, 20, 50} (default 5)** and return `{ success, data, totalItems, currentPage, totalPages, pageSize, … }` (legacy `requests`/`users`, `total`, `page`, `limit`, `pages` keys retained). Server-side `skip`/`limit`/`countDocuments`; totals always reflect the real collection contents.

## Database collections
`user`, `session`, `account`, `verification`, `jwks` (BetterAuth) and `users` (app profiles/roles/status), `donationRequests`, `funding`, `contacts`.

## Deployment
Deploy on any Node host: **Render** via `render.yaml` (`npm start` → `node server.js` listens), or **Vercel** — `server.js` dual-mode exports the Express app when imported and only calls `listen()` when run directly; `vercel.json` rewrites all traffic to it with a 60s function cap (the chat stream falls back to non-streaming under serverless buffering). Set env vars, register the Stripe webhook endpoint `POST /api/funding/webhook`, and add the frontend origin to `CLIENT_ORIGIN`. Database: MongoDB Atlas — always the `roktoSetu` database (`DB_NAME=roktoSetu` in both `render.yaml` and the code default; the `roktoSetu_e2e_test` database is used only by local automated tests and is never referenced by deployment config).

Chatbot deployment checklist:
1. Set `GEMINI_API_KEY` and `GEMINI_AI_MODEL` in the backend host's server-side environment (never in `NEXT_PUBLIC_*` or committed files). `.env` is gitignored; `.env.example` holds placeholders only.
2. Set the frontend's `NEXT_PUBLIC_API_URL` to the deployed backend URL (HTTPS) and add the deployed frontend origin to the server's `CLIENT_ORIGIN` so CORS preflight allows `Authorization`/`Content-Type` for `POST /api/chat` and `POST /api/chat/stream`.
3. Confirm the host allows long-lived streaming responses for `/api/chat/stream` (no HTTP response buffering/compression, proxy timeout > 45 s, HTTP/2 or HTTP/1.1 keep-alive fine). If it does not, the client automatically falls back to `POST /api/chat` (nonstreaming) when the stream endpoint is unavailable.
4. Monitor logs for `[chatbot] AI provider error (...)` (redacted, no secrets). Missing or invalid credentials will show as fallback responses to users and one server-side log line per failed request.
