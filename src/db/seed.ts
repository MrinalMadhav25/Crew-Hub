/**
 * Seeds a "Seed Crew" (join code SEED-CREW) with ~10 fake people across 3 teams,
 * the last 5 days of standups (in the crew's timezone) and blockers in every
 * status with a few comments. Join it from your own account with the code.
 *
 * Idempotent: the seed crew is found by its join code and seed users by their
 * "<name>.seed@example.com" email; both are deleted (cascading to their content)
 * before re-seeding. Real users, other crews and their data are never touched.
 * Seed users sign in with the password "seed-pass-2026".
 *
 *   npm run db:seed
 */
import "./load-env";
import { eq, like, sql } from "drizzle-orm";
import { hash } from "@node-rs/argon2";
import { addDays, DEFAULT_TIME_ZONE, todayIn } from "@/lib/dates";
import { db } from "./index";
import { blockers, comments, crewMembers, crews, standups, users, type BlockerStatus, type CrewRole } from "./schema";

const SEED_CODE = "SEEDCREW"; // shown as SEED-CREW
const SEED_PASSWORD = "seed-pass-2026";
const TIME_ZONE = DEFAULT_TIME_ZONE;

const PEOPLE: { name: string; team: string; role: CrewRole }[] = [
  { name: "Aarav Sharma", team: "Platform", role: "member" },
  { name: "Diya Patel", team: "Platform", role: "member" },
  { name: "Kabir Mehta", team: "Platform", role: "member" },
  { name: "Ananya Iyer", team: "Data", role: "member" },
  { name: "Rohan Gupta", team: "Data", role: "member" },
  { name: "Meera Nair", team: "Data", role: "member" },
  { name: "Ishaan Reddy", team: "Design", role: "member" },
  { name: "Sara Khan", team: "Design", role: "member" },
  { name: "Vikram Joshi", team: "Design", role: "member" },
  { name: "Priya Desai", team: "Platform", role: "owner" },
];

const WORK = [
  ["Set up the local dev environment", "Pick up my first ticket on the onboarding board"],
  ["Paired on the auth middleware", "Write tests for the session refresh"],
  ["Read through the data pipeline docs", "Build the daily active users query"],
  ["Sketched three options for the empty states", "Get feedback in design crit"],
  ["Fixed flaky CI job", "Add retries to the webhook consumer"],
  ["Cleaned up the events table", "Draft the dashboard for weekly signups"],
  ["Reviewed two PRs", "Ship the settings page behind a flag"],
  ["Usability test notes", "Turn the findings into tickets"],
];

const BLOCKERS: {
  author: number;
  title: string;
  description: string;
  tags: string[];
  status: BlockerStatus;
  claimer?: number;
  resolution?: string;
  daysAgo: number;
  comments?: [number, string][];
}[] = [
  {
    author: 0,
    title: "Docker compose fails on Apple Silicon",
    description: "Postgres container exits with 'exec format error'. Tried pulling again, same thing.",
    tags: ["docker", "setup"],
    status: "open",
    daysAgo: 0,
    comments: [[1, "I had this, try adding platform: linux/amd64 to the service."]],
  },
  {
    author: 3,
    title: "No read access to the analytics warehouse",
    description: "Getting permission denied on the events schema. Who approves access requests?",
    tags: ["access", "data"],
    status: "open",
    daysAgo: 1,
  },
  {
    author: 7,
    title: "Figma library components are out of date",
    description: "The button variants in the shared library don't match production. Which one is the source of truth?",
    tags: ["figma", "design-system"],
    status: "open",
    daysAgo: 0,
  },
  {
    author: 2,
    title: "OAuth callback URL mismatch on preview deploys",
    description: "Google sign-in fails on Vercel preview URLs with redirect_uri_mismatch.",
    tags: ["auth", "vercel"],
    status: "claimed",
    claimer: 9,
    daysAgo: 1,
    comments: [
      [9, "Preview URLs change per deploy, so they can't all be registered. Looking into a stable alias."],
      [2, "Thanks! Happy to pair on it."],
    ],
  },
  {
    author: 4,
    title: "dbt model takes 40 minutes to build",
    description: "The sessions model does a full refresh every run. Not sure how to make it incremental.",
    tags: ["dbt", "data", "performance"],
    status: "claimed",
    claimer: 5,
    daysAgo: 2,
  },
  {
    author: 1,
    title: "Tests fail only in CI with timezone errors",
    description: "Date tests pass locally (IST) but fail in CI (UTC).",
    tags: ["testing", "ci"],
    status: "resolved",
    claimer: 0,
    resolution: "Set TZ=UTC in the test script and use explicit time zones in the date helpers.",
    daysAgo: 3,
    comments: [[0, "Classic! Pinning TZ in package.json fixed it for me too."]],
  },
  {
    author: 6,
    title: "Can't export icons as SVG",
    description: "Export panel only offers PNG for the icon set.",
    tags: ["figma"],
    status: "resolved",
    resolution: "The icons were flattened images. Re-imported the vector source and SVG export works.",
    daysAgo: 4,
  },
  {
    author: 5,
    title: "Jupyter kernel keeps dying on large CSV",
    description: "Loading the 3GB events export crashes the kernel.",
    tags: ["python", "data", "performance"],
    status: "resolved",
    claimer: 9,
    resolution: "Read it in chunks with pandas chunksize, or better, query the warehouse directly.",
    daysAgo: 2,
  },
];

const DAYS = 5;

async function main() {
  const today = todayIn(TIME_ZONE);
  const [{ branch }] = await db.execute<{ branch: string | null }>(
    sql`select current_setting('neon.branch_id', true) as branch`,
  );
  console.log(`Database host: ${new URL(process.env.DATABASE_URL!).hostname}${branch ? ` (Neon branch ${branch})` : ""}`);
  console.log(`Seeding "Seed Crew", days ending ${today} (${TIME_ZONE})`);

  const passwordHash = await hash(SEED_PASSWORD);

  await db.transaction(async (tx) => {
    const oldCrews = await tx.delete(crews).where(eq(crews.joinCode, SEED_CODE)).returning({ id: crews.id });
    const removed = await tx.delete(users).where(like(users.email, "%.seed@example.com")).returning({ id: users.id });
    if (oldCrews.length || removed.length) console.log(`Removed the previous seed crew and ${removed.length} seed users`);

    const inserted = await tx
      .insert(users)
      .values(
        PEOPLE.map((p) => ({
          name: p.name,
          email: `${p.name.split(" ")[0].toLowerCase()}.seed@example.com`,
          image: null,
          passwordHash,
        })),
      )
      .returning({ id: users.id });
    const ids = inserted.map((u) => u.id);

    const [crew] = await tx
      .insert(crews)
      .values({ name: "Seed Crew", joinCode: SEED_CODE, timezone: TIME_ZONE, createdBy: ids[PEOPLE.length - 1] })
      .returning({ id: crews.id });
    await tx
      .insert(crewMembers)
      .values(PEOPLE.map((p, i) => ({ crewId: crew.id, userId: ids[i], role: p.role, team: p.team })));

    // Standups: members only, last DAYS days, with a few gaps (today has the most gaps).
    const standupRows: (typeof standups.$inferInsert)[] = [];
    for (let d = 0; d < DAYS; d++) {
      const date = addDays(today, -d);
      PEOPLE.forEach((p, i) => {
        if (p.role !== "member") return;
        const skip = d === 0 ? i % 3 === 0 : (i + d) % 5 === 0;
        if (skip) return;
        const [yesterday, todayText] = WORK[(i + d) % WORK.length];
        const at = new Date(`${date}T04:00:00Z`); // ~09:30 IST
        at.setUTCMinutes(at.getUTCMinutes() + i * 7);
        standupRows.push({ crewId: crew.id, userId: ids[i], date, yesterday, today: todayText, createdAt: at, updatedAt: at });
      });
    }
    const createdStandups = await tx
      .insert(standups)
      .values(standupRows)
      .returning({ id: standups.id, userId: standups.userId, date: standups.date });
    const standupFor = (userId: string, date: string) =>
      createdStandups.find((s) => s.userId === userId && s.date === date)?.id ?? null;

    for (const b of BLOCKERS) {
      const date = addDays(today, -b.daysAgo);
      const createdAt = new Date(`${date}T05:00:00Z`);
      createdAt.setUTCMinutes(createdAt.getUTCMinutes() + b.author * 3);
      const [row] = await tx
        .insert(blockers)
        .values({
          crewId: crew.id,
          authorId: ids[b.author],
          standupId: standupFor(ids[b.author], date),
          title: b.title,
          description: b.description,
          tags: b.tags,
          status: b.status,
          claimedById: b.claimer !== undefined ? ids[b.claimer] : null,
          resolution: b.resolution ?? null,
          createdAt,
          resolvedAt: b.status === "resolved" ? new Date(createdAt.getTime() + 6 * 3600_000) : null,
        })
        .returning({ id: blockers.id });

      if (b.comments?.length) {
        await tx.insert(comments).values(
          b.comments.map(([who, body], k) => ({
            blockerId: row.id,
            authorId: ids[who],
            body,
            createdAt: new Date(createdAt.getTime() + (k + 1) * 45 * 60_000),
          })),
        );
      }
    }

    console.log(
      `Inserted ${ids.length} users, ${createdStandups.length} standups, ${BLOCKERS.length} blockers`,
    );
    console.log(`Join it with the code SEED-CREW, or sign in as e.g. aarav.seed@example.com / ${SEED_PASSWORD}`);
  });

  const [{ n }] = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${users}`);
  console.log(`Users in database: ${n}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
