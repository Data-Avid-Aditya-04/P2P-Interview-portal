# Peer Mock Interview Portal — SSB

A web platform for running peer-to-peer mock interviews: attendance,
no-repeat pairing, live scoring against the run sheet's Card A / Card B
rubric, a leaderboard, and per-student analytics.

Built as a real Next.js app with a Postgres database and Google OAuth
restricted to `@scaler.com` accounts — not a demo, a deployable product.

## What's actually been verified vs. what needs your real credentials

Everything in this codebase has been built and tested against a **real
PostgreSQL 16 database** running in the build sandbox, and a **real
production build** of the Next.js app. Specifically verified:

- The full database schema, created and confirmed against live Postgres
  (`prisma/verification.sql` — see note on Prisma below).
- The no-repeat pairing rule, enforced by an actual database `UNIQUE`
  constraint — a real INSERT attempting to repeat a pair was tested and
  **rejected by Postgres itself**, not just "should work" logic.
- The pairing algorithm (`lib/pairing.ts`), covered by 9 automated tests in
  `lib/pairing.test.ts`, including 200-trial randomized stress tests. Run
  them yourself: `npm run test`.
- The scorecard submission SQL, verified column-by-column against a live
  database on both insert and update paths (this caught and fixed a real
  parameter-numbering bug during development — see the comment in
  `app/api/scorecard/route.ts` for details).
- The leaderboard aggregation queries (combined / interviewee / interviewer
  views), verified against seeded data with hand-checked expected values.
- A full production build (`next build`) compiles cleanly with zero errors
  and zero warnings across every page and API route.
- Every API route was hit with real HTTP requests while unauthenticated,
  confirming they return proper `401 { error: "Not signed in." }` JSON
  rather than silently succeeding or redirecting (this also caught and
  fixed a real bug — see "Bugs found and fixed" below).
- The `@scaler.com` domain-restriction logic was tested against edge cases
  including subdomain and suffix tricks (`scaler.com.evil.com`,
  `fakescaler.com`) to confirm it can't be bypassed.

**What could NOT be verified in this sandbox**, and needs your own
environment: a real Google OAuth login (the sandbox has no route to
`accounts.google.com`), and an actual Vercel deployment (needs your
account). The steps below are exact and tested against the same codebase
structure, but you are the first to complete an actual end-to-end login.

## Bugs found and fixed during development

Being upfront about this because it's the whole point of building this
properly rather than guessing: two genuine bugs were caught by testing
against a real server, not by re-reading code.

1. **Scorecard SQL parameter collision.** The `ON CONFLICT DO UPDATE`
   clause reused `$1`, `$2`... indices that collided with the INSERT's own
   parameters, so updating an existing scorecard would have silently
   written the wrong values into the wrong columns. Found by running the
   exact query against live Postgres with real values and checking each
   stored column by hand.
2. **API routes were being redirected instead of returning 401.** The
   original middleware redirected *all* unauthenticated requests
   (including API calls) to `/login`, which means a `fetch('/api/roster')`
   call from a signed-out session would receive an HTML login page instead
   of JSON, and `res.json()` would throw a confusing parse error. Found by
   hitting the running server with `curl` and noticing the response wasn't
   what any client code expected. Fixed so API routes always return real
   JSON error responses instead.

## Tech stack and why

- **Next.js 16 (App Router)** — pages and API routes in one codebase,
  deploys natively to Vercel with zero config.
- **PostgreSQL** — a real relational database. The no-repeat-pairing rule
  is enforced by a database `UNIQUE` constraint, not just application code,
  so it can't be bypassed by a bug or a race condition.
- **NextAuth v5 (Auth.js) + Google OAuth** — sign-in restricted server-side
  to `@scaler.com` addresses (see `auth.ts`).
- **Raw `pg` queries, not Prisma, at runtime.** A `prisma/schema.prisma`
  file is included and fully describes the schema (useful if you want
  Prisma's migration tooling later), but the app itself uses hand-written
  parameterized SQL via the `pg` driver. This was a build-environment
  constraint, not a preference: Prisma's CLI needs to download engine
  binaries from `binaries.prisma.sh`, which wasn't reachable from the
  sandbox used to build and verify this. `prisma/verification.sql` is the
  DDL translated field-for-field from the schema, and is what was actually
  run against a live database to prove the schema is sound. In your own
  environment (with normal internet access), `npx prisma migrate dev` will
  work fine against `prisma/schema.prisma` and will produce the identical
  schema — switching to it later is optional, not required.
- **Zod** — runtime validation on every API route's input.
- **Vitest** — real unit tests for the pairing algorithm.
- **Tailwind CSS v4** — styling, using the paper/scorecard visual language
  from the original run sheet (cream background, pen-green for
  "scored/complete", rust for "needs attention").

## Project structure

```
app/
  login/              Google sign-in page
  dashboard/          Landing page after login — today's pairing at a glance
  roster/             Admin: add/view students
  session/            Admin: mark attendance, generate pairs
  score/              Everyone: live scoring for today's pairs
  leaderboard/         Everyone: rankings (combined/interviewee/interviewer)
  analytics/          Everyone: per-student score trend + attendance
  api/                All backend routes (see below)
lib/
  db.ts               Postgres connection pool
  pairing.ts          Pure pairing algorithm (no I/O — see lib/pairing.test.ts)
  auth-helpers.ts     requireUser() / requireAdmin() used by every API route
auth.ts               NextAuth config — Google OAuth + @scaler.com restriction
proxy.ts              Route protection (redirects unauth'd page visits to /login)
prisma/
  schema.prisma       Full schema definition (for future Prisma CLI use)
  verification.sql    Hand-translated DDL, actually run against live Postgres
```

## Deploying this for real — step by step

### 1. Get a Postgres database

Any of these work; all have free tiers sufficient for a cohort this size:

- **[Neon](https://neon.tech)** — recommended, generous free tier, scales to zero when idle
- **[Supabase](https://supabase.com)** — free tier, comes with a nice admin UI
- **[Vercel Postgres](https://vercel.com/docs/storage/vercel-postgres)** — tightest integration if you're already deploying to Vercel

Create a database, copy the connection string (it looks like
`postgresql://user:password@host/dbname?sslmode=require`).

### 2. Set up the database schema

From your own machine (with normal internet access, so Prisma's engine
binaries are reachable):

```bash
npm install
npx prisma generate
# Point DATABASE_URL in .env.local at your real database first, then:
npx prisma db push
```

This creates every table, constraint, and index from `prisma/schema.prisma`
— the identical schema already verified in this sandbox via
`prisma/verification.sql`.

Alternatively, if you'd rather not touch Prisma at all, connect directly
with `psql` and run `prisma/verification.sql` against your database — it's
the exact same schema, hand-translated.

### 3. Create a Google OAuth client

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials
2. Create an OAuth 2.0 Client ID (Web application)
3. Add an authorized redirect URI: `https://<your-vercel-domain>/api/auth/callback/google`
   (you'll get the exact domain in step 5 — you can come back and add this after)
4. Copy the Client ID and Client Secret

### 4. Set your first admin

The very first user needs to be manually promoted to admin, since there's
no admin yet to add students or promote anyone. After you've deployed and
signed in once with your own `@scaler.com` account (which creates your
`User` row as a `STUDENT` by default), run this against your production
database:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'your-email@scaler.com';
```

You can do this from Neon/Supabase's SQL editor in their dashboard, no
local setup needed.

### 5. Deploy to Vercel

```bash
npm install -g vercel   # if you don't have it
vercel login
vercel
```

Or connect the GitHub repo directly at [vercel.com/new](https://vercel.com/new)
for automatic deploys on every push.

In your Vercel project settings → Environment Variables, add:

| Variable | Value |
|---|---|
| `DATABASE_URL` | your Postgres connection string from step 1 |
| `NEXTAUTH_SECRET` | generate with `openssl rand -base64 32` |
| `NEXTAUTH_URL` | your Vercel URL, e.g. `https://mock-interview.vercel.app` |
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |

Redeploy after adding env vars (Vercel does this automatically on save, or
trigger it manually from the dashboard).

### 6. Verify it end-to-end

1. Visit your deployed URL — should redirect to `/login`
2. Sign in with an `@scaler.com` Google account — should succeed and land
   on `/dashboard`
3. Try signing in with a non-`@scaler.com` account — should be rejected
4. Run the SQL from step 4 to make yourself admin
5. Refresh — you should now see Roster and Sessions in the nav
6. Add a few students, mark attendance, generate pairs, score a round

## Local development

```bash
npm install
cp .env.example .env.local   # fill in real values, or point at a local Postgres
npm run dev
```

## Running the tests

```bash
npm run test        # pairing algorithm unit tests
npm run build       # full production build + type check
```

## Known limitations / things to decide later

- **Analytics visibility**: any signed-in student can currently view any
  other student's analytics (matches the existing paper-based process,
  where scorecards are already shared). If you want this locked to
  "admins + the student themselves," it's a single check documented at
  the top of `app/api/analytics/[userId]/route.ts`.
- **No email notifications** — students need to check the dashboard
  themselves to see if they've been paired. Adding this would mean
  integrating an email provider (Resend, SendGrid) — not built here, but
  straightforward to add as a next step.
- **Round timer isn't a live shared clock** — the original run sheet's 37
  minute structure (Prep 5 / Interview 15 / Case 8 / Scoring 4 / Debrief 5)
  is documented in the scoring page copy, but there's no synced on-screen
  countdown in this version. Worth adding if pairs tend to run over.
