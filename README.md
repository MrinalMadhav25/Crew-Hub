# Crew Hub

Async daily standups and a blocker board for remote intern cohorts.

- **/today**: post (or update) your standup for today. Toggle **I'm blocked** to also open a blocker linked to the standup.
- **/feed**: everyone's standups for a day, a team filter, and a collapsible **Not posted yet** list.
- **/blockers**: Open / Claimed / Resolved tabs, team filter, tag chips and text search.
- **/blockers/[id]**: details, comments, and Claim / Unclaim / Resolve.
- **/admin**: (admins only, from the user menu) set people's role and team.

"Today" is always the current calendar day in **Asia/Kolkata (IST)**, computed on the server.

## Stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS v4 + shadcn/ui · Postgres + Drizzle ORM · Auth.js v5 (Google) · zod

## Setup

Requires Node.js 20.12+ and a Postgres 13+ database (local, [Neon](https://neon.tech), [Supabase](https://supabase.com), …).

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run db:migrate           # create tables, enums and indexes
npm run db:seed              # optional: fake users, standups and blockers
npm run dev                  # http://localhost:3000
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. |
| `AUTH_SECRET` | Session encryption secret. Generate with `npx auth secret` or `openssl rand -base64 33`. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth client credentials. |
| `ALLOWED_EMAIL_DOMAIN` | Only emails ending in `@<domain>` can sign in, e.g. `acme.com`. Subdomains are *not* accepted. If unset, every sign-in is refused. |
| `ADMIN_EMAILS` | Comma-separated emails that get the `admin` role on their **first** sign-in. |
| `DATABASE_POOL_MAX` | Optional, default `5`. Max Postgres connections per server instance. |

### Google OAuth client

1. Google Cloud Console → **APIs & Services → Credentials → Create credentials → OAuth client ID** (type *Web application*).
2. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your-production-domain>/api/auth/callback/google`
3. Copy the client ID and secret into `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`.

If your organisation uses Google Workspace, set the OAuth consent screen to *Internal*. The app passes `hd=<ALLOWED_EMAIL_DOMAIN>` to Google as a hint, but the domain is always re-checked on the server.

## Roles and permissions

| Role | How you get it |
| --- | --- |
| `intern` | Default for everyone. |
| `admin` | Listed in `ADMIN_EMAILS` at first sign-in, or promoted by another admin on **/admin**. |
| `mentor` | Set by an admin on **/admin**. |

Teams are also set by admins on **/admin**. Everyone shows up there after their first sign-in.

All rules are enforced in server actions. Blocker transitions are single conditional `UPDATE`s, so they are race-free:

| Action | Who | Guard (SQL `WHERE`) |
| --- | --- | --- |
| Claim | anyone | `status = 'open'`. If 0 rows are updated, someone else claimed it first. |
| Unclaim | the claimer | `status = 'claimed' AND claimed_by_id = me` |
| Resolve (note required) | author, claimer, mentor, admin | `status <> 'resolved'` and, for interns, `author_id = me OR claimed_by_id = me` |
| Comment | anyone | the blocker exists |
| Edit role/team | admin | an admin cannot remove their own admin role |

The **Not posted yet** list only includes users with the `intern` role.

## Database

Schema: [src/db/schema.ts](src/db/schema.ts). Migrations live in [drizzle/](drizzle/).

```bash
npm run db:generate   # after editing schema.ts: writes a new SQL migration to drizzle/
npm run db:migrate    # applies pending migrations to DATABASE_URL
npm run db:studio     # browse data in Drizzle Studio
npm run db:seed       # (re)seed demo data
```

Indexes for the common queries:

- `standups (date)`, plus the unique index on `(user_id, date)`: feed by day, upsert, and the "not posted" anti-join.
- `blockers (status, created_at DESC, id DESC)`: blocker tabs, newest first.
- `blockers USING gin (tags)`: tag filter (`tags @> ARRAY[...]`).
- `blockers (standup_id)`: blocker badges on feed cards.
- `comments (blocker_id, created_at)`: comment threads.
- `users (team)`: team filters.

Text search uses `ILIKE`. With tens of thousands of blockers, add `pg_trgm` GIN indexes on `title`, `description` and `resolution`, or switch to Postgres full-text search.

Lists use offset pagination: 20 per page, 50 for "Not posted yet". Each query fetches one extra row to detect a next page instead of running `COUNT(*)`.

### Seed data

`npm run db:seed` creates 10 users across the **Platform**, **Data** and **Design** teams (9 interns and 1 mentor). It also adds standups for the last 5 IST days, with some gaps, and 8 blockers across all three statuses, some with comments.

Seed emails look like `aarav.seed@<ALLOWED_EMAIL_DOMAIN>`. Re-running the seed deletes and recreates only those users and their content, so your real data is untouched. You can't sign in as seed users. Sign in with your own Google account and you'll see them in the feed and on the board.

## Deploying to Vercel

1. **Database**: create a Postgres database (Neon via the Vercel Marketplace is easiest). Use the **pooled** connection string for `DATABASE_URL`. The client sets `prepare: false`, so it works with PgBouncer in transaction mode.
2. **Run migrations** against the production database from your machine:
   ```bash
   DATABASE_URL="postgres://…production…" npm run db:migrate
   ```
   Or run them on every deploy by setting Vercel's **Build Command** to `npm run db:migrate && npm run build`. If you do, the build needs a *direct* (non-pooled) URL for migrations, so keep it in `DATABASE_URL` for the build step or adapt [drizzle.config.ts](drizzle.config.ts).
3. **Import the repo** in Vercel. The framework is detected automatically.
4. **Environment variables** (Project → Settings → Environment Variables): `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL_DOMAIN`, `ADMIN_EMAILS`.
5. **Google OAuth**: add `https://<your-domain>/api/auth/callback/google` as a redirect URI. Preview deployments have changing URLs, so Google sign-in only works on domains you've registered, such as production or a fixed preview alias.
6. Deploy, then sign in with an account listed in `ADMIN_EMAILS` and assign teams and mentors on **/admin**.

Optionally, set `DATABASE_POOL_MAX=1`–`3` on Vercel. Each serverless instance holds its own pool.

## Project layout

```
src/
  auth.ts                    Auth.js config (Google, domain check, user upsert)
  app/
    signin/                  sign-in page
    (app)/                   authenticated pages + top nav layout
      today/ feed/ blockers/ blockers/[id]/ admin/
  server/
    actions.ts               all mutations (Server Actions, zod-validated)
    queries.ts               read queries
  lib/
    session.ts               requireUser(): current user loaded from the DB
    permissions.ts           blocker permission rules (shared by UI and actions)
    validation.ts            zod schemas
    dates.ts                 IST date helpers
  db/
    schema.ts  index.ts  seed.ts
  components/                shadcn/ui primitives + small shared components
drizzle/                     SQL migrations
```

## Notes and next steps

- Sessions are JWTs, so there are no session tables. Roles are always read from the database on each request, so changes take effect immediately.
- Users can't delete standups, or edit blockers outside today's standup. These would be easy additions.
- Possible next steps: Slack/email reminders for "not posted yet", keyset pagination for very large boards, `pg_trgm` search.
