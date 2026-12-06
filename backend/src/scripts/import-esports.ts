import { readFile } from "node:fs/promises";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { leagues } from "../modules/esports/competitions";

const key = z.string().trim().min(1).max(255);
const code = z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/);
const instant = z.string().datetime({ offset: true }).transform((value) => new Date(value));
const amount = z.number().int().nonnegative();
const schedule = z.object({
  matchObjectId: key, source: key, externalId: key, fixtureId: key.nullish(),
  startsAt: instant.nullable(), datePrecision: z.enum(["confirmed", "day", "unknown"]),
  status: z.enum(["live", "finished", "postponed", "cancelled"]).nullish(), observedAt: instant,
}).strict().refine((item) => (item.datePrecision === "unknown") === (item.startsAt === null), "Date et précision incohérentes");
const standing = z.object({
  league: code.refine((value) => leagues.some((league) => league.code === value), "Ligue inconnue"),
  season: z.number().int().min(2010).max(2100), split: code.optional(), phase: code.optional(),
  source: key, observedAt: instant,
  groups: z.array(z.object({
    label: key, rows: z.array(z.object({
      key, name: key, rank: amount.positive().nullable(), wins: amount, losses: amount, draws: amount,
      gamesWon: amount.nullable(), gamesLost: amount.nullable(),
    }).strict()).min(1),
  }).strict()).min(1),
}).strict();
const input = z.object({ schedules: z.array(schedule).default([]), standings: z.array(standing).default([]) }).strict();

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Usage : npm run esports:import -- chemin-du-fichier.json");
  const entries = input.parse(JSON.parse(await readFile(file, "utf8")));
  const counts = await prisma.$transaction(async (db) => {
    let schedules = 0;
    let standings = 0;
    const ids = [...new Set(entries.schedules.map((item) => item.matchObjectId))];
    if (ids.length) {
      const existing = await db.match.findMany({
        where: { objectname: { in: ids }, game: { equals: "leagueoflegends", mode: "insensitive" } },
        select: { objectname: true },
      });
      if (existing.length !== ids.length) {
        const found = new Set(existing.map((item) => item.objectname));
        throw new Error(`Identifiants de série absents : ${ids.filter((id) => !found.has(id)).join(", ")}`);
      }
    }
    for (const item of entries.schedules) {
      schedules += await db.$executeRaw`
        INSERT INTO esports_schedule (match_objectname, source, external_id, fixture_id, starts_at, date_precision, status, observed_at)
        VALUES (${item.matchObjectId}, ${item.source}, ${item.externalId}, ${item.fixtureId ?? null}, ${item.startsAt},
          ${item.datePrecision}, ${item.status ?? null}, ${item.observedAt})
        ON CONFLICT (match_objectname) DO UPDATE SET
          source = EXCLUDED.source, external_id = EXCLUDED.external_id, fixture_id = EXCLUDED.fixture_id,
          starts_at = EXCLUDED.starts_at, date_precision = EXCLUDED.date_precision, status = EXCLUDED.status,
          observed_at = EXCLUDED.observed_at
        WHERE esports_schedule.observed_at < EXCLUDED.observed_at
      `;
    }
    for (const item of entries.standings) {
      standings += await db.$executeRaw`
        INSERT INTO esports_standings (league, season, split, phase, source, rows, observed_at)
        VALUES (${item.league}, ${item.season}, ${item.split ?? ""}, ${item.phase ?? ""}, ${item.source},
          ${JSON.stringify(item.groups)}::jsonb, ${item.observedAt})
        ON CONFLICT (league, season, split, phase) DO UPDATE SET
          source = EXCLUDED.source, rows = EXCLUDED.rows, observed_at = EXCLUDED.observed_at
        WHERE esports_standings.observed_at < EXCLUDED.observed_at
      `;
    }
    return { schedules, standings };
  }, { timeout: 60_000 });
  console.log(counts);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
