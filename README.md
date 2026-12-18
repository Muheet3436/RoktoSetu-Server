# RoktoSetu — Server (Backend API)

**Connecting Lives. Inspiring Hope.**

## Live URLs
- Backend API: _set after deployment_
- Frontend (Vercel): _set after deployment_
- GitHub (server): _set Assignment 10 server repo URL after creation_
- GitHub (client): _set Assignment 10 client repo URL after creation_

## Features
- Express modular API with JWT verification (BetterAuth JWKS), role-based authorization (admin / volunteer / donor), blocked-user protection, ownership checks, input validation, MongoDB (Atlas) persistence
- Donation requests CRUD with ownership rules, atomic accept (`pending → inprogress`, double-accept rejected), status updates (`done`/`canceled` from `inprogress`)
- Admin user management (block/unblock, promote donor→volunteer, donor/volunteer→admin)
- Donor search (active donors only, no sensitive fields exposed)
- Funding: Stripe Checkout (payment mode), webhook + server-side session verification, idempotent records (unique `stripeSessionId`), accurate totals
- ImgBB image upload (key server-side only)
- AI chatbot endpoint using Gemini or OpenAI (key server-side only; returns 503 until configured — never faked)
- Contact form storage, public statistics, dashboard statistics

## Tech stack & packages
- Node.js ≥20, Express 5, MongoDB driver, `jose` (JWT/JWKS verification), `stripe`, `multer` (ImgBB), `cors`, `dotenv`

## Installation
```bash
npm install
cp .env.example .env       # fill values (see below)
npm start                  # http://localhost:5000
npm run check              # syntax-check all modules
```

## Environment variables (`.env`)
| Variable | Purpose |
|---|---|
| `PORT` | Server port (default 5000) |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `DB_NAME` | `roktoSetu` |
| `BETTER_AUTH_SECRET` | Must match client |
| `BETTER_AUTH_URL` | Client origin that mints JWTs (trusted issuer) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe (use test mode keys until live) |
| `IMGBB_API_KEY` | ImgBB avatar uploads |
| `GEMINI_API_KEY` **or** `OPENAI_API_KEY` | AI chatbot provider key |
| `CLIENT_ORIGIN` | Comma-separated allowed frontend origins (CORS) |

## Admin creation
```bash
npm run make-admin -- admin@example.com
```
(The user must have logged in at least once so accounts are synced.)

## API overview
| Method | Route | Auth |
|---|---|---|
| GET | `/api/health`, `/api/public/stats`, `/api/public/requests/featured` | public |
| POST | `/api/contact` | public |
| GET/PATCH | `/api/me` | JWT (PATCH: active users) |
| GET | `/api/donors/search?bloodGroup=&district=&upazila=` | JWT |
| POST | `/api/donation-requests` | JWT + active |
| GET | `/api/donation-requests/mine`, `/mine/recent` | JWT |
| GET | `/api/donation-requests` | JWT (donors: pending only; admin/volunteer: all) |
| GET/PUT/DELETE | `/api/donation-requests/:id` | JWT + ownership/admin rules |
| POST | `/api/donation-requests/:id/accept` | JWT + active donor (atomic) |
| PATCH | `/api/donation-requests/:id/status` | JWT + active (owner/donor/admin/volunteer) |
| GET | `/api/dashboard/stats` | JWT |
| GET | `/api/admin/users` | admin |
| POST | `/api/admin/users/:id/block|unblock|promote` | admin |
| GET | `/api/funding` | public |
| POST | `/api/funding/create-checkout-session`, `/verify-session` | JWT + active |
| POST | `/api/funding/webhook` | Stripe signature |
| POST | `/api/upload/image` | public multipart (type/size limits) |
| POST | `/api/chat` | JWT (503 until AI key is set) |

## Database collections
`user` (BetterAuth), `users` (app profiles/roles), `donationRequests`, `funding`, `contacts`

## Deployment
Backend on any Node host (Render blueprint in `render.yaml`): set env vars, register the Stripe webhook endpoint `POST /api/funding/webhook`, add the frontend origin to `CLIENT_ORIGIN`. Database: MongoDB Atlas.
