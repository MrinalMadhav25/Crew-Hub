/**
 * Demo data for recording a product video of Crew Hub.
 *
 * WIPES ALL APP DATA (crews, memberships, comments, blockers, standups, users, login
 * attempts) in one transaction and recreates one crew, "CSX Winter Interns", with a
 * fixed, realistic cohort, so every recording take starts the same. All dates are
 * relative to "today" in the crew's timezone (Asia/Kolkata), and standups only exist
 * on weekdays, so the data always looks fresh.
 *
 *   # PowerShell
 *   $env:ALLOW_DEMO_SEED="true"; npm run db:seed:demo
 *   # bash
 *   ALLOW_DEMO_SEED=true npm run db:seed:demo
 *
 * Env:
 *   ALLOW_DEMO_SEED=true   required, and must come from the shell (a value in .env.local is ignored)
 *   DEMO_USER_EMAIL        your email (shell or .env.local). You become the crew owner "Mayank Agarwal"
 *                          on team Platform, with standups for the previous 4 weekdays but not today.
 *   DEMO_USER_PASSWORD     optional, 8+ characters. Lets you sign in with email + password. Without
 *                          it your account has no password and you sign in with Google.
 *   DATABASE_URL           from .env.local as usual
 *
 * The crew's join code is DEMO-2026. Every fake @crewhub.example person has the
 * password "demo-pass-2026", so you can sign in as any of them.
 *
 * If your row already exists, its id and photo are kept across re-seeds, so you stay
 * signed in between takes. Note: each Google sign-in replaces the name with your Google
 * profile name, so run the seed again after signing in if you want "Mayank Agarwal" on screen.
 */
import { addDays, isWeekend, todayIn } from "../src/lib/dates";

// Read the guard before .env.local is loaded, so it can only be enabled per run from the shell.
const allowDemoSeed = process.env.ALLOW_DEMO_SEED;

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

if (allowDemoSeed !== "true") {
  fail(
    "Refusing to run: this script deletes ALL users, standups, blockers and comments.\n" +
      "  Set ALLOW_DEMO_SEED=true in the shell for this run, e.g.\n" +
      '    PowerShell: $env:ALLOW_DEMO_SEED="true"; npm run db:seed:demo\n' +
      "    bash:       ALLOW_DEMO_SEED=true npm run db:seed:demo",
  );
}

// Same as src/db/load-env.ts: existing shell env vars win over the files.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing file is fine
  }
}

const demoEmail = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
if (!demoEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(demoEmail)) {
  fail("Set DEMO_USER_EMAIL to the email you will sign in with.");
}
const demoPassword = process.env.DEMO_USER_PASSWORD || undefined;
if (demoPassword !== undefined && (demoPassword.length < 8 || demoPassword.length > 128)) {
  fail("DEMO_USER_PASSWORD must be 8 to 128 characters (or leave it unset to sign in with Google).");
}
if (!process.env.DATABASE_URL) fail("DATABASE_URL is not set.");

const { db } = await import("../src/db");
const { blockers, comments, crewMembers, crews, loginAttempts, standups, users } = await import("../src/db/schema");
const { hash } = await import("@node-rs/argon2");

const CREW_NAME = "CSX Winter Interns";
const CREW_TIME_ZONE = "Asia/Kolkata";
const CREW_JOIN_CODE = "DEMO2026"; // shown as DEMO-2026
const FAKE_PASSWORD = "demo-pass-2026";
const { eq, sql } = await import("drizzle-orm");

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

type Team = "Platform" | "Frontend" | "Data";
type Key =
  | "priya" | "karthik"
  | "rohan" | "arjun" | "vikram" | "nikhil"
  | "ananya" | "tanvi" | "ishaan" | "sneha"
  | "meera" | "kavya" | "diya" | "aarav";

const PEOPLE: { key: Key; name: string; team: Team; role: "mentor" | "member" }[] = [
  { key: "priya", name: "Priya Nair", team: "Platform", role: "mentor" },
  { key: "karthik", name: "Karthik Rao", team: "Frontend", role: "mentor" },
  { key: "rohan", name: "Rohan Mehta", team: "Platform", role: "member" },
  { key: "arjun", name: "Arjun Reddy", team: "Platform", role: "member" },
  { key: "vikram", name: "Vikram Singh", team: "Platform", role: "member" },
  { key: "nikhil", name: "Nikhil Verma", team: "Platform", role: "member" },
  { key: "ananya", name: "Ananya Iyer", team: "Frontend", role: "member" },
  { key: "tanvi", name: "Tanvi Shah", team: "Frontend", role: "member" },
  { key: "ishaan", name: "Ishaan Gupta", team: "Frontend", role: "member" },
  { key: "sneha", name: "Sneha Kulkarni", team: "Frontend", role: "member" },
  { key: "meera", name: "Meera Joshi", team: "Data", role: "member" },
  { key: "kavya", name: "Kavya Menon", team: "Data", role: "member" },
  { key: "diya", name: "Diya Patel", team: "Data", role: "member" },
  { key: "aarav", name: "Aarav Sharma", team: "Data", role: "member" },
];

// Reserved .example domain: these addresses can never belong to a real person.
const emailFor = (name: string) => `${name.toLowerCase().replace(/\s+/g, ".")}@crewhub.example`;

// ---------------------------------------------------------------------------
// Standups: [yesterday, today] per slot. Slots 0-4 are the previous 5 weekdays
// (oldest first), slot 5 is today. null = didn't post that day.
// ---------------------------------------------------------------------------

type Entry = [yesterday: string, today: string] | null;

const STANDUPS: Partial<Record<Key, Entry[]>> = {
  rohan: [
    ["Got the orders service running locally with Docker Compose. The seed data took a while to load.", "Pick up ORD-142: add pagination to the orders API."],
    ["Added cursor pagination to GET /orders and updated the OpenAPI spec.", "Write tests for the edge cases: empty page, last page, bad cursor."],
    ["Wrote the pagination tests and found a real bug: orders with the same created_at were skipped. Fixed it by adding id as a tiebreaker.", "Open the PR and get Priya to review it."],
    ["Pagination PR is merged 🎉 Started moving the session cache to the shared Redis cluster.", "Deploy the Redis change to staging and watch the error rates."],
    ["Tried the staging deploy. It fails at the health check with ECONNREFUSED on Redis.", "Keep digging. Checking whether the staging Redis host or the security group changed."],
    ["Compared staging and local Redis config. The URL looks right, so I think it's networking, not code.", "Still blocked on the staging deploy. Picking up the rate limiting ticket in the meantime so I'm not idle."],
  ],
  arjun: [
    ["Finished the onboarding checklist and got access to staging.", "Start on the health check endpoint for the notifications service."],
    ["Added /healthz to the notifications service. It checks the DB and the queue connection.", "Hook the health check into the Kubernetes readiness probe."],
    ["Readiness probe is live on staging. Pods that can't reach the queue stop getting traffic now.", "Help Diya with her staging DB timeout, then start on structured logging."],
    ["Helped Diya get onto the staging DB. Switched the notifications service to JSON logs.", "Add request IDs to the logs so we can follow one request across services."],
    ["Request IDs now flow from the gateway into the notifications logs.", "Write a short doc on searching the logs by request ID."],
    ["Wrote the log search doc and shared it in #platform.", "Pairing with Rohan on the staging Redis error, I'm hitting the same thing on my deploy."],
  ],
  vikram: [
    ["Read through the CI pipeline config and the deploy scripts.", "Speed up CI by caching node_modules between runs."],
    null,
    ["Added dependency caching to CI. Build went from 9 min to just under 5.", "Split the test job so lint and unit tests run in parallel."],
    ["CI now runs lint, typecheck and tests as separate parallel jobs.", "Fix the flaky checkout e2e test that keeps failing main."],
    ["The flaky checkout test was racing the payment mock. Replaced the sleep with a proper wait, 20 green runs in a row.", "Clean up old preview environments that are still running."],
    null,
  ],
  nikhil: [
    ["Got the new checkout flow running locally behind its feature flag. Thanks Priya for pointing me to the flags file.", "Add the address validation step to the new checkout."],
    ["Address validation is wired up to the postcode lookup API.", "Handle the lookup API being slow or down. Checkout should never get stuck on it."],
    ["Added a 2s timeout that falls back to manual entry.", "Unit tests for the validation and the fallback path."],
    ["Tests done, coverage on the checkout module is up to 84%.", "Demo the address step in the platform sync."],
    ["Demoed the address step. Main feedback: the error message is too technical.", "Reword the error copy and ship it behind the flag to 10% of staging users."],
    null,
  ],
  ananya: [
    ["Set up React Testing Library for the dashboard package.", "Write tests for the KPI cards."],
    ["KPI card tests are in: 14 tests covering loading, empty and error states.", "Tests for the date range picker."],
    ["Date range picker tests done. Found and fixed an off-by-one on the end date.", "Start on tests for the revenue chart."],
    ["Revenue chart tests are written, but mocking canvas took most of the afternoon.", "Get the dashboard tests running in CI."],
    ["Added the dashboard tests to the CI workflow and opened the PR.", "Fix whatever CI complains about and get it merged."],
    ["The dashboard tests pass locally in about 40s, but the CI job times out after 10 min. Bumping the timeout didn't help.", "Figure out why Jest hangs only in CI. Flagged it as a blocker in case someone has seen this."],
  ],
  tanvi: [
    ["Finished the profile page layout and matched it to the Figma spec.", "Hook the profile form up to the API."],
    ["Profile form saves now, with inline validation errors from the API.", "Add avatar upload to the profile page."],
    ["Avatar upload works with a crop preview. Large files still need handling.", "Resize images in the browser before upload and cap them at 2 MB."],
    ["Client-side resize is in. A 12 MB photo now uploads as about 300 KB.", "Accessibility pass on the profile page with Karthik."],
    ["Accessibility pass done: fixed the focus order and added labels to the icon buttons.", "Write the PR description and get it reviewed."],
    ["Profile page PR has two approvals, just addressing a couple of small comments.", "Merge it and pick up the notification settings screen."],
  ],
  ishaan: [
    ["Read through the dashboard codebase and how data fetching works.", "Start on the filter bar for the dashboard."],
    ["Built the filter bar UI: team, date range and status.", "Sync the filters to the URL so they survive a refresh."],
    ["Filters are synced to the URL and the back button behaves now.", "Connect the filters to the chart queries."],
    ["Paired with Karthik on the dashboard filters. We moved all the filter state into one hook, much cleaner.", "Finish connecting the filters to the charts."],
    ["Filters drive the chart queries now, but the revenue chart flickers on every filter change.", "Figure out the flicker. Posted it as a blocker in case someone has seen it."],
    ["Built the dashboard empty state, with a button to clear filters.", "Pair with Karthik on the chart flicker after lunch."],
  ],
  sneha: [
    ["Fixed the layout shift on the pricing page when web fonts load.", "Look into the Lighthouse score for the landing page."],
    ["Landing page Lighthouse performance went from 62 to 81, mostly image sizes and lazy loading.", "Convert the hero images to AVIF."],
    ["Hero images are AVIF now, with a JPEG fallback.", "Add a skeleton loader to the pricing table."],
    ["Pricing table skeleton is in. Also fixed a dark mode contrast issue on the plan badges.", "Start the mobile nav redesign."],
    ["Mobile nav is about halfway. The menu animation is janky on older iPhones.", "Finish the mobile nav and test it on BrowserStack."],
    null,
  ],
  meera: [
    ["Went through the analytics data dictionary and the events schema.", "First draft of the weekly retention query."],
    ["Retention query works on the sample data, with cohorts by signup week.", "Check the numbers against last quarter's report."],
    ["Numbers are within 1% of the report. The gap is test accounts, so I'm filtering those out.", "Finish the test account filter."],
    ["Test accounts are filtered out and the numbers match the report now.", "Run the query on the full event exports."],
    ["Retention query is ready for the full dataset.", "Run it on the full exports, but I get AccessDenied on the analytics S3 bucket. Flagged it."],
    ["Priya raised the IAM request. While waiting I built the retention curve chart on the sample data.", "Run the full query as soon as access comes through."],
  ],
  kavya: [
    ["Set up Airflow locally with the team's docker compose file.", "Port the daily signups script into an Airflow DAG."],
    ["First version of the signups DAG is written. It runs fine as a plain Python script.", "Add retries and an alert on failure."],
    null,
    ["Retries and a Slack alert on failure are in.", "Backfill the last 90 days of signups."],
    ["Backfill ran overnight: 90 days loaded, no gaps.", "Add a data quality check for duplicate user IDs."],
    ["Wrote the duplicate check as a new task in the DAG.", "My DAG runs are stuck in 'queued' locally. Posted a blocker and reading the scheduler logs."],
  ],
  diya: [
    ["Finished the SQL module in the onboarding course.", "Pull last month's churn numbers for the product review."],
    ["Pulled the churn numbers: 4.2% monthly, slightly down from the month before.", "Rebuild the churn query against the staging database so it uses live data."],
    ["Couldn't connect to the staging DB, the connection kept timing out.", "Work on the churn breakdown from the CSV export until that's sorted."],
    ["Arjun helped me get onto the staging DB. The churn query runs on live data now.", "Break churn down by plan and signup channel."],
    ["Churn by plan is done. Annual plans churn far less, as expected, but the referral channel is surprisingly high.", "Dig into referral churn with Aarav."],
    ["Aarav and I found that most referral churn comes from one campaign with a 100% discount code.", "Write up the referral churn findings for the growth team."],
  ],
  aarav: [
    ["Cleaned up the events table: removed about 2M duplicate rows from a bad import.", "Add a unique constraint so it can't happen again."],
    ["Unique constraint is on, with a migration that dedupes first.", "Document the events table columns in the data dictionary."],
    ["Documented 31 columns. A few look unused, so I opened a ticket to drop them.", "Help Diya speed up the churn query."],
    ["Added an index on (user_id, created_at). The churn query went from 40s to 3s.", "Start on the referral attribution model."],
    ["Paired with Diya on referral churn. One campaign looks off.", "Pull the raw referral events for that campaign."],
    null,
  ],
};

/** Your standups: the previous 4 weekdays (slots 1-4). Today is left for you to post on camera. */
const ME_STANDUPS: Entry[] = [
  null,
  ["Reviewed the intern PRs from last week and left notes on the orders pagination change.", "Plan the staging Redis migration with Priya."],
  ["Wrote up the Redis migration plan and the rollback steps.", "Mid-cohort check-ins with the Frontend team."],
  ["Check-ins done. Ananya and Ishaan are ready for bigger tickets.", "Fix the AWS access process so interns don't wait days for IAM approvals."],
  ["Drafted an access request template with the infra team. Approvals should be same-day now.", "Prep the cohort showcase demo."],
  null,
];

/** How long ago each of today's 8 posts went up, in minutes. */
const TODAY_MINUTES_AGO: Partial<Record<Key, number>> = {
  rohan: 245,
  kavya: 200,
  arjun: 185,
  tanvi: 150,
  ananya: 120,
  ishaan: 95,
  meera: 70,
  diya: 35,
};

// ---------------------------------------------------------------------------
// Blockers
// ---------------------------------------------------------------------------

type CommentSpec = { who: Key; body: string; minutesAfter: number };
type BlockerSpec = {
  author: Key;
  title: string;
  description: string;
  tags: string[];
  status: "open" | "claimed" | "resolved";
  claimer?: Key;
  resolution?: string;
  /** Posted together with the author's standup in that slot (so it's linked), or N hours ago. */
  created: { standupSlot: number; fallbackHoursAgo: number } | { hoursAgo: number };
  resolvedHoursAgo?: number;
  comments?: CommentSpec[];
};

const H = 60; // minutes per hour, for readability

const BLOCKERS: BlockerSpec[] = [
  {
    author: "rohan",
    title: "Staging deploy fails with ECONNREFUSED on Redis",
    description:
      "The staging deploy fails at the health check with \"Error: connect ECONNREFUSED 10.20.3.14:6379\". The same build works locally against Docker Redis, and nothing in our Redis config changed this week.",
    tags: ["deploy", "redis"],
    status: "open",
    created: { hoursAgo: 30 },
    comments: [{ who: "arjun", body: "Seeing the same since Friday.", minutesAfter: 4 * H }],
  },
  {
    author: "ananya",
    title: "Jest tests time out only in CI",
    description:
      "All tests pass locally in ~40s but the CI job times out after 10 min. Started after we added the dashboard tests.",
    tags: ["testing", "ci"],
    status: "open",
    created: { standupSlot: 5, fallbackHoursAgo: 2 },
  },
  {
    author: "meera",
    title: "Need read access to the analytics S3 bucket",
    description:
      "I need the full event exports for the retention analysis, but reading from s3://analytics-events gives AccessDenied. My role only has access to the sample bucket.",
    tags: ["access", "aws"],
    status: "claimed",
    claimer: "priya",
    created: { standupSlot: 4, fallbackHoursAgo: 26 },
    comments: [{ who: "priya", body: "Raised the IAM request, should be approved by EOD.", minutesAfter: 55 }],
  },
  {
    author: "diya",
    title: "Staging DB connection times out",
    description:
      "psql to the staging database hangs for about 30 seconds and then fails with \"connection timed out\". The local DB works, and I'm using the credentials from the onboarding doc.",
    tags: ["database", "vpn"],
    status: "resolved",
    claimer: "arjun",
    resolution:
      "Staging DB only accepts traffic from the company VPN. Connect to the VPN, then retry. Added a note to the onboarding doc.",
    created: { hoursAgo: 3 * 24 + 5 },
    resolvedHoursAgo: 3 * 24,
    comments: [
      { who: "arjun", body: "Are you connected to the company network? Staging is locked down.", minutesAfter: 25 },
      { who: "diya", body: "That was it. Thanks Arjun!", minutesAfter: 5 * H + 10 },
    ],
  },
  {
    author: "tanvi",
    title: "npm install fails with EACCES on Windows",
    description:
      "npm install fails partway through with \"EACCES: permission denied, rename\" inside node_modules. Running the terminal as administrator gives the same error.",
    tags: ["setup", "windows"],
    status: "resolved",
    claimer: "karthik",
    resolution: "Don't install inside OneDrive. Move the repo to C:\\dev and reinstall.",
    created: { hoursAgo: 9 * 24 + 2 },
    resolvedHoursAgo: 8 * 24 + 21,
    comments: [{ who: "tanvi", body: "Moved it to C:\\dev and the install finished in under two minutes. Thank you!", minutesAfter: 6 * H }],
  },
  {
    author: "nikhil",
    title: "Can't find where feature flags are configured",
    description:
      "I need to turn on the new checkout flow locally, but I can't find where feature flags are defined. Searching the repo for \"featureFlag\" didn't turn up anything useful.",
    tags: ["config"],
    status: "resolved",
    claimer: "priya",
    resolution: "Flags live in config/flags.ts, and env overrides go in .env.local.",
    created: { hoursAgo: 7 * 24 + 4 },
    resolvedHoursAgo: 7 * 24 + 2,
  },
  {
    author: "kavya",
    title: "Airflow DAG runs stuck in 'queued' locally",
    description:
      "Since I added the duplicate check task, every DAG run sits in 'queued' and never starts. The Airflow UI loads fine and restarting the containers didn't help.",
    tags: ["airflow", "data"],
    status: "open",
    created: { standupSlot: 5, fallbackHoursAgo: 3 },
    comments: [
      { who: "aarav", body: "Is the scheduler container running? If only the webserver is up, nothing picks up queued runs.", minutesAfter: 40 },
    ],
  },
  {
    author: "ishaan",
    title: "Dashboard chart flickers on every filter change",
    description:
      "When any filter changes, the revenue chart goes blank for a moment and then redraws, as if the whole chart remounts. Happens in Chrome and Firefox.",
    tags: ["react", "frontend"],
    status: "claimed",
    claimer: "karthik",
    created: { standupSlot: 4, fallbackHoursAgo: 22 },
    comments: [
      {
        who: "karthik",
        body: "I think the query key is a new object on every render, so it refetches and unmounts the chart. Let's pair on it after lunch.",
        minutesAfter: 40,
      },
      { who: "ishaan", body: "Sounds good, I'll push a branch with a small repro.", minutesAfter: 52 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Time helpers (all "days" are calendar days in the crew's timezone, IST)
// ---------------------------------------------------------------------------

const now = Date.now();
const today = todayIn(CREW_TIME_ZONE);
const todayIsWeekday = !isWeekend(today);
const startOfTodayIst = new Date(`${today}T00:00:00+05:30`).getTime();

/** The previous `n` weekdays before today, oldest first. */
function previousWeekdays(n: number): string[] {
  const days: string[] = [];
  for (let d = addDays(today, -1); days.length < n; d = addDays(d, -1)) if (!isWeekend(d)) days.push(d);
  return days.reverse();
}
const SLOTS = [...previousWeekdays(5), today]; // slot 5 = today
const minutesAgo = (m: number) => new Date(now - m * 60_000);
/** A time of day in IST on a given date. */
const istAt = (date: string, hour: number, minute: number) =>
  new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+05:30`);
/** Never in the future, never before today began (if it was meant for today). */
const clampToday = (d: Date) => new Date(Math.min(now - 60_000, Math.max(startOfTodayIst + 60_000, d.getTime())));

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const dbUrl = new URL(process.env.DATABASE_URL!);
const [{ branch }] = await db.execute<{ branch: string | null }>(
  sql`select current_setting('neon.branch_id', true) as branch`,
);
console.log("\nCrew Hub demo seed");
console.log("──────────────────");
console.log(`Database host : ${dbUrl.hostname}`);
console.log(`Database name : ${dbUrl.pathname.replace(/^\//, "") || "(default)"}`);
if (branch) console.log(`Neon branch   : ${branch}`);
console.log(`Demo user     : ${demoEmail} (owner, ${demoPassword ? "password from DEMO_USER_PASSWORD" : "no password: sign in with Google"})`);
console.log(`Crew          : ${CREW_NAME}, join code DEMO-2026`);
console.log(`Today (IST)   : ${today}${todayIsWeekday ? "" : " (weekend: no standups for today)"}`);
console.log(`Weekdays used : ${SLOTS.slice(0, 5).join(", ")}`);
console.log("\nWiping crews, members, comments, blockers, standups, users and login attempts, then recreating demo data…");
if (todayIsWeekday && now - startOfTodayIst < 5 * 3600_000) {
  console.log("Note: it's early in the IST day, so today's post times are squeezed into the time since midnight.");
}

// argon2 is slow on purpose: hash before the transaction so it stays short.
const fakeHashes = await Promise.all(PEOPLE.map(() => hash(FAKE_PASSWORD)));
const myHash = demoPassword ? await hash(demoPassword) : null;

const summary = await db.transaction(async (tx) => {
  // Keep your row's id (and Google photo) so an existing session stays valid between takes.
  const [existingMe] = await tx
    .select({ id: users.id, image: users.image })
    .from(users)
    .where(eq(users.email, demoEmail))
    .limit(1);

  const deleted = {
    comments: (await tx.delete(comments).returning({ id: comments.id })).length,
    blockers: (await tx.delete(blockers).returning({ id: blockers.id })).length,
    standups: (await tx.delete(standups).returning({ id: standups.id })).length,
    members: (await tx.delete(crewMembers).returning({ id: crewMembers.userId })).length,
    crews: (await tx.delete(crews).returning({ id: crews.id })).length,
    users: (await tx.delete(users).returning({ id: users.id })).length,
  };
  await tx.delete(loginAttempts);

  const cohortStart = new Date(now - 24 * 24 * 3600_000);
  const [me] = await tx
    .insert(users)
    .values({
      id: existingMe?.id,
      email: demoEmail,
      name: "Mayank Agarwal",
      image: existingMe?.image ?? null,
      passwordHash: myHash,
      createdAt: new Date(now - 40 * 24 * 3600_000),
    })
    .returning({ id: users.id });

  const inserted = await tx
    .insert(users)
    .values(
      PEOPLE.map((p, i) => ({ email: emailFor(p.name), name: p.name, image: null, passwordHash: fakeHashes[i], createdAt: cohortStart })),
    )
    .returning({ id: users.id, email: users.email });
  const id = Object.fromEntries(PEOPLE.map((p) => [p.key, inserted.find((u) => u.email === emailFor(p.name))!.id])) as Record<Key, string>;

  // The crew, with you as owner. Mentors are crew mentors, interns are members.
  const [crew] = await tx
    .insert(crews)
    .values({ name: CREW_NAME, joinCode: CREW_JOIN_CODE, timezone: CREW_TIME_ZONE, createdBy: me.id, createdAt: new Date(now - 40 * 24 * 3600_000) })
    .returning({ id: crews.id });
  await tx.insert(crewMembers).values([
    { crewId: crew.id, userId: me.id, role: "owner", team: "Platform", joinedAt: new Date(now - 40 * 24 * 3600_000) },
    ...PEOPLE.map((p) => ({ crewId: crew.id, userId: id[p.key], role: p.role, team: p.team, joinedAt: cohortStart })),
  ]);

  // Standups
  const rows: (typeof standups.$inferInsert)[] = [];
  const addStandups = (userId: string, entries: Entry[], personIndex: number, key?: Key) => {
    entries.forEach((entry, slot) => {
      if (!entry) return;
      const date = SLOTS[slot];
      let at: Date;
      if (slot === 5) {
        if (!todayIsWeekday) return;
        at = clampToday(minutesAgo((key && TODAY_MINUTES_AGO[key]) ?? 60));
      } else {
        // Between ~09:05 and ~11:00 IST, varying by person and day.
        const offset = (personIndex * 13 + slot * 29) % 110;
        at = istAt(date, 9, 5);
        at.setUTCMinutes(at.getUTCMinutes() + offset);
      }
      rows.push({ crewId: crew.id, userId, date, yesterday: entry[0], today: entry[1], createdAt: at, updatedAt: at });
    });
  };
  PEOPLE.forEach((p, i) => {
    const entries = STANDUPS[p.key];
    if (entries) addStandups(id[p.key], entries, i, p.key);
  });
  addStandups(me.id, ME_STANDUPS, PEOPLE.length);

  const createdStandups = await tx
    .insert(standups)
    .values(rows)
    .returning({ id: standups.id, userId: standups.userId, date: standups.date, createdAt: standups.createdAt });
  const standupOn = (userId: string, date: string) => createdStandups.find((s) => s.userId === userId && s.date === date);

  // Blockers + comments
  for (const b of BLOCKERS) {
    let createdAt: Date;
    let standupId: string | null = null;
    if ("standupSlot" in b.created) {
      const s = standupOn(id[b.author], SLOTS[b.created.standupSlot]);
      // A blocker flagged in the standup form is saved together with that standup.
      createdAt = s ? s.createdAt : minutesAgo(b.created.fallbackHoursAgo * H);
      standupId = s?.id ?? null;
    } else {
      createdAt = minutesAgo(b.created.hoursAgo * H);
      standupId = standupOn(id[b.author], new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(createdAt))?.id ?? null;
    }

    const [row] = await tx
      .insert(blockers)
      .values({
        crewId: crew.id,
        authorId: id[b.author],
        standupId,
        title: b.title,
        description: b.description,
        tags: b.tags,
        status: b.status,
        claimedById: b.claimer ? id[b.claimer] : null,
        resolution: b.resolution ?? null,
        createdAt,
        resolvedAt: b.resolvedHoursAgo !== undefined ? minutesAgo(b.resolvedHoursAgo * H) : null,
      })
      .returning({ id: blockers.id });

    if (b.comments?.length) {
      await tx.insert(comments).values(
        b.comments.map((c) => ({
          blockerId: row.id,
          authorId: id[c.who],
          body: c.body,
          createdAt: new Date(Math.min(now - 2 * 60_000, createdAt.getTime() + c.minutesAfter * 60_000)),
        })),
      );
    }
  }

  return { deleted, keptMyId: Boolean(existingMe), standups: rows.length, crewId: crew.id };
});

const notPosted = todayIsWeekday
  ? PEOPLE.filter((p) => p.role === "member" && !STANDUPS[p.key]?.[5]).map((p) => p.name)
  : [];
const byStatus = (s: BlockerSpec["status"]) => BLOCKERS.filter((b) => b.status === s).length;

console.log(
  `\nDeleted : ${summary.deleted.crews} crews, ${summary.deleted.members} memberships, ${summary.deleted.users} users, ${summary.deleted.standups} standups, ${summary.deleted.blockers} blockers, ${summary.deleted.comments} comments`,
);
console.log(
  `Created : ${PEOPLE.length + 1} users (you as owner + ${PEOPLE.filter((p) => p.role === "mentor").length} mentors + ${PEOPLE.filter((p) => p.role === "member").length} members), ${summary.standups} standups, ${BLOCKERS.length} blockers (${byStatus("open")} open, ${byStatus("claimed")} claimed, ${byStatus("resolved")} resolved), ${BLOCKERS.reduce((n, b) => n + (b.comments?.length ?? 0), 0)} comments`,
);
console.log(`Crew    : ${CREW_NAME} (/c/${summary.crewId}), join code DEMO-2026`);
console.log(
  `You     : ${summary.keptMyId ? "existing account kept (same id, you stay signed in)" : demoPassword ? "new account, sign in with your email and DEMO_USER_PASSWORD" : "new account, sign in with Google to claim it"}; no standup today`,
);
console.log(`Others  : any @crewhub.example person signs in with the password "${FAKE_PASSWORD}"`);
if (todayIsWeekday) console.log(`Not posted today (members): ${notPosted.join(", ")}`);
console.log("\n✔ Demo data ready.\n");
process.exit(0);
