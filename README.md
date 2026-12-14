# Crew Hub

Async daily standups and a blocker board for remote teams and intern cohorts. Anyone can create a **crew**; others join it with a code or an invite link. A person can be in several crews and switch between them from the nav.

- **/**: landing page when signed out. Signed in, it opens your last crew, or offers **Create a crew** / **Join a crew** if you have none.
- **/c/[crewId]/today**: post (or update) your standup for today. Toggle **I'm blocked** to also open a blocker linked to the standup.
- **/c/[crewId]/feed**: everyone's standups for a day, a team filter, and a collapsible **Not posted yet** list.
- **/c/[crewId]/blockers**: Open / Claimed / Resolved tabs, team filter, tag chips and text search.
- **/c/[crewId]/blockers/[id]**: details, comments, and Claim / Unclaim / Resolve.
- **/c/[crewId]/settings**: owners rename the crew, set its timezone, share or regenerate the join code, turn joining on or off, and manage members' roles and teams. Mentors can view the member list. Members get a 404.
- **/crews/new**, **/crews/join**: create a crew, or join one with a code.
- **/join/[code]**: invite link. Shows a **Join &lt;crew&gt;** button (a POST, so opening the link never joins by itself). Signed-out visitors sign up or sign in first and come straight back.

"Today" is the current calendar day in the **crew's timezone** (default Asia/Kolkata), computed on the server. Weekends follow it too.

## Stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS v4 + shadcn/ui · Postgres + Drizzle ORM · Auth.js v5 (email + password, optional Google) · argon2 · zod

## Setup

Requires Node.js 20.12+ and a Postgres 13+ database (local, [Neon](https://neon.tech), [Supabase](https://supabase.com), …).

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run db:migrate           # create tables, enums and indexes
npm run db:seed              # optional: a "Seed Crew" with fake people, standups and blockers
npm run dev                  # http://localhost:3000
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. |
| `AUTH_SECRET` | Session encryption secret. Generate with `npx auth secret` or `openssl rand -base64 33`. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Optional. Google OAuth client credentials. The **Continue with Google** button only appears when both are set. |
| `DATABASE_POOL_MAX` | Optional, default `5`. Max Postgres connections per server instance. |

### Google OAuth client (optional)

1. Google Cloud Console → **APIs & Services → Credentials → Create credentials → OAuth client ID** (type *Web application*).
2. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your-production-domain>/api/auth/callback/google`
3. Copy the client ID and secret into `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.

## Accounts

- **Sign up** with name, email and password (at least 8 characters). Passwords are hashed with argon2id. Emails are stored trimmed and lowercased.
- **Sign in** with email and password. A wrong email or password always shows "Email or password is incorrect".
- **Rate limit**: after 10 failed password attempts for an email within 15 minutes, password sign-in for that email is refused with "Too many attempts, try again later". A successful sign-in clears the count. Attempts are stored in `login_attempts`.
- **Google** (when configured) creates or reuses an account by verified email. Accounts are never linked automatically: Google sign-in for an email that has a password shows "This email uses password sign-in", and password sign-up for a Google account's email shows "This email uses Google sign-in".
- Sessions are JWTs, but every page and action re-reads the user from the database. A deleted user is signed out on their next request.

## Crews, roles and permissions

Each crew has a name, a timezone and a join code: 8 characters shown as `XXXX-XXXX`, generated from an alphabet without look-alikes (no `0 O 1 I L`). Codes are matched case-insensitively, with or without the dash. Regenerating a code makes the old code and invite link stop working immediately.

| Crew role | How you get it | Can |
| --- | --- | --- |
| `owner` | You created the crew, or an owner promoted you. | Everything below, plus crew settings and member management. |
| `mentor` | Set by an owner. | Resolve any blocker in the crew; view the member list. |
| `member` | Default when you join. | Post standups, claim, unclaim, comment, resolve your own or claimed blockers. |

A crew always has at least one owner: the last owner can't leave, be removed, or be demoted. When someone leaves or is removed, their posts stay, and blockers they had claimed go back to **Open**.

Every page and action checks membership, and every query is scoped by `crew_id`, so a blocker id from another crew is a 404. All rules are enforced in server actions. Blocker transitions are single conditional `UPDATE`s, so they are race-free:

| Action | Who | Guard (SQL `WHERE`) |
| --- | --- | --- |
| Claim | any member | `crew_id = this crew AND status = 'open'`. If 0 rows are updated, someone else claimed it first. |
| Unclaim | the claimer | `status = 'claimed' AND claimed_by_id = me` |
| Resolve (note required) | author, claimer, mentor, owner | `status <> 'resolved'` and, for members, `author_id = me OR claimed_by_id = me` |
| Comment | any member | the blocker is in this crew |

The **Not posted yet** list only includes people with the `member` role.

## Database

Schema: [src/db/schema.ts](src/db/schema.ts). Migrations live in [drizzle/](drizzle/).

```bash
npm run db:generate   # after editing schema.ts: writes a new SQL migration to drizzle/
npm run db:migrate    # applies pending migrations to DATABASE_URL
npm run db:studio     # browse data in Drizzle Studio
npm run db:seed       # (re)seed the "Seed Crew"
```

Tables: `users`, `crews`, `crew_members` (primary key `(crew_id, user_id)`, with `role` and `team`), `standups`, `blockers`, `comments`, `login_attempts`.

Indexes for the common queries:

- `standups (crew_id, date)`, plus the unique index on `(crew_id, user_id, date)`: feed by day, upsert, and the "not posted" anti-join.
- `blockers (crew_id, status, created_at)`: blocker tabs, newest first.
- `blockers USING gin (tags)`: tag filter (`tags @> ARRAY[...]`).
- `blockers (standup_id)`: blocker badges on feed cards.
- `comments (blocker_id, created_at)`: comment threads.
- `crew_members (crew_id, team)` and `crew_members (user_id)`: team filters and "my crews".
- `login_attempts (email, attempted_at)`: the sign-in rate limit.

Text search uses `ILIKE`. With tens of thousands of blockers, add `pg_trgm` GIN indexes on `title`, `description` and `resolution`, or switch to Postgres full-text search.

Lists use offset pagination: 20 per page, 50 for "Not posted yet". Each query fetches one extra row to detect a next page instead of running `COUNT(*)`.

### Migrating from the single-crew version

Migration `0001_crews` converts an existing database in one transaction:

1. Creates `crews`, `crew_members` and `login_attempts`, and adds `users.password_hash`.
2. If there are any users, creates one crew, **CSX Winter Interns** (Asia/Kolkata), with a random join code.
3. Adds every user to it: `admin` → owner, `mentor` → mentor, `intern` → member, keeping their team. If there were no admins, the earliest user becomes owner.
4. Sets `crew_id` on every standup and blocker, then makes it required.
5. Drops `users.role`, `users.team` and the `user_role` enum.

Existing users have no password, so they keep signing in with Google: keep `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` set in any environment that has them.

### Seed data

`npm run db:seed` creates the crew **Seed Crew** (join code `SEED-CREW`) with 10 people across the **Platform**, **Data** and **Design** teams (1 owner and 9 members), standups for the last 5 days with some gaps, and 8 blockers across all three statuses, some with comments. Join it from your own account with the code, or sign in as a seed user, e.g. `aarav.seed@example.com` / `seed-pass-2026`.

Re-running the seed deletes and recreates only that crew and the `*.seed@example.com` users, so real data is untouched.

### Demo data for recordings

`npm run db:seed:demo` resets the database to a fixed demo crew for product videos. **It deletes all crews, users, standups, blockers, comments and login attempts**, so only use it on a dev branch.

```bash
# PowerShell
$env:ALLOW_DEMO_SEED="true"; $env:DEMO_USER_EMAIL="you@example.com"; npm run db:seed:demo
# bash
ALLOW_DEMO_SEED=true DEMO_USER_EMAIL=you@example.com npm run db:seed:demo
```

- `ALLOW_DEMO_SEED=true` must be set in the shell; a value in `.env.local` is ignored. `DEMO_USER_EMAIL` and `DEMO_USER_PASSWORD` can live in `.env.local`.
- The script prints the database host (and Neon branch) before writing. Everything runs in one transaction.
- It creates the crew **CSX Winter Interns** (Asia/Kolkata) with the join code `DEMO-2026`: 2 mentors and 12 members across Platform, Frontend and Data, 5 weekdays of standups, 8 of 12 members posted today, and 8 blockers in every status. Dates are relative to today, and standups only exist on weekdays.
- Every fake `@crewhub.example` person signs in with the password `demo-pass-2026`.
- You become the owner, "Mayank Agarwal" on Platform, with standups for the previous 4 weekdays and none today, so you can post one on camera. Set `DEMO_USER_PASSWORD` (8+ characters) to sign in with a password; without it your account has none and you sign in with Google. Re-running keeps your row's id, so you stay signed in between takes.
- Each Google sign-in replaces your name with your Google profile name. Sign in first, then run the seed, to show "Mayank Agarwal".

## Deploying to Vercel

1. **Database**: create a Postgres database (Neon via the Vercel Marketplace is easiest). Use the **pooled** connection string for `DATABASE_URL`. The client sets `prepare: false`, so it works with PgBouncer in transaction mode.
2. **Run migrations** against the production database from your machine:
   ```bash
   DATABASE_URL="postgres://…production…" npm run db:migrate
   ```
   Or run them on every deploy by setting Vercel's **Build Command** to `npm run db:migrate && npm run build`. If you do, the build needs a *direct* (non-pooled) URL for migrations, so keep it in `DATABASE_URL` for the build step or adapt [drizzle.config.ts](drizzle.config.ts).
3. **Import the repo** in Vercel. The framework is detected automatically.
4. **Environment variables** (Project → Settings → Environment Variables): `DATABASE_URL`, `AUTH_SECRET`, and optionally `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
5. **Google OAuth** (optional): add `https://<your-domain>/api/auth/callback/google` as a redirect URI. Preview deployments have changing URLs, so Google sign-in only works on domains you've registered, such as production or a fixed preview alias.
6. Deploy, sign up, and create your first crew.

Optionally, set `DATABASE_POOL_MAX=1`–`3` on Vercel. Each serverless instance holds its own pool.

## Project layout

```
src/
  auth.ts                    Auth.js config (credentials + optional Google, rate limit)
  proxy.ts                   remembers the last crew you opened (cookie)
  app/
    page.tsx                 landing / create-or-join / redirect to your last crew
    signin/ signup/          auth pages
    crews/new/ crews/join/   create or join a crew
    join/[code]/             invite links
    c/[crewId]/              crew pages + nav layout (membership checked here and in every page)
      today/ feed/ blockers/ blockers/[id]/ settings/
  server/
    actions.ts               standup and blocker mutations (Server Actions, zod-validated)
    crew-actions.ts          create / join / leave crews, settings, members
    auth-actions.ts          sign in, sign up, sign out
    queries.ts               read queries, all scoped by crew
  lib/
    session.ts               getCurrentUser(), requireMembership(): loaded from the DB
    permissions.ts           crew and blocker permission rules (shared by UI and actions)
    validation.ts            zod schemas
    dates.ts  timezones.ts   timezone-aware date helpers
    join-code.ts  password.ts
  db/
    schema.ts  index.ts  seed.ts
  components/                shadcn/ui primitives + shared components
scripts/seed-demo.ts         demo data for recordings
drizzle/                     SQL migrations
```

## Known limitations

- **No email verification.** Anyone can sign up with any email address, including one they don't own. That also allows account squatting: if someone signs up with your email before you do, you can't create an account with it (and Google sign-in for that email is refused because the account uses a password). Email verification is the planned follow-up.
- **No password reset** yet, for the same reason: it needs outgoing email.
- The login rate limit is per email, not per IP, so an attacker can lock an email out of password sign-in for 15 minutes.
- Users can't delete standups, or edit blockers outside today's standup.
- Possible next steps: email verification and password reset, Slack/email reminders for "not posted yet", keyset pagination for very large boards, `pg_trgm` search.
