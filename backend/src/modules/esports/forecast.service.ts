import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { inScope, matchSummary, pageOf, type Scope } from "./calendar.service";
import { catalogue, type Catalogue } from "./esports.repository";
import { evaluate, evaluatePublished, forecast, modelVersion, ratingsFor, type Forecast } from "./forecast";
import { stateOf, type Fixture } from "./match-data";

type SnapshotPayload = Forecast & { teamKeys: (string | null)[] };
type Stored = { matchObjectId: string; version: string; capturedAt: Date; scheduledAt: Date; payload: Prisma.JsonValue };

function storedFor(match: Fixture, row: Stored) {
  const payload = row.payload as unknown as SnapshotPayload;
  if (!match.date || +row.capturedAt >= +match.date || !payload.display || payload.probability === null) return null;
  const [a, b] = payload.teamKeys;
  const [first, second] = match.opponentOrder;
  if (a === first && b === second) return payload;
  if (a !== second || b !== first) return null;
  return {
    ...payload, teamKeys: [b, a], probability: 1 - payload.probability, display: [...payload.display].reverse(),
    coverage: [...payload.coverage].reverse(), recent: [...payload.recent].reverse(),
    factors: payload.factors.map((factor) => ({ ...factor, side: 1 - factor.side })),
  };
}

const recentPublications = new WeakMap<Catalogue, Map<string, { until: number; forecast: Forecast }>>();

async function publishFor(data: Catalogue, matches: Fixture[], now: Date) {
  const memory = recentPublications.get(data) ?? new Map<string, { until: number; forecast: Forecast }>();
  const readings = new Map<string, Forecast>();
  const toStore = [];
  for (const match of matches) {
    const saved = memory.get(match.id);
    if (saved && +now < saved.until && match.date && +now < +match.date && stateOf(match, now) === "upcoming") {
      readings.set(match.id, saved.forecast);
      continue;
    }
    const calculated = forecast(match, ratingsFor(data), now);
    readings.set(match.id, calculated);
    if (match.date && calculated.probability !== null) {
      toStore.push({ matchObjectId: match.id, version: modelVersion, capturedAt: now, scheduledAt: match.date,
        payload: { ...calculated, teamKeys: match.opponentOrder } });
    }
  }
  if (toStore.length) {
    const inserted = await prisma.esportsForecast.createMany({ data: toStore, skipDuplicates: true });
    if (inserted.count !== toStore.length) {
      const actual = await prisma.esportsForecast.findMany({
        where: { capturedAt: now, version: modelVersion, matchObjectId: { in: toStore.map((row) => row.matchObjectId) } },
      });
      for (const row of actual) readings.set(row.matchObjectId, row.payload as unknown as SnapshotPayload);
    }
    for (const row of toStore) memory.set(row.matchObjectId, { until: +now + 5 * 60_000, forecast: readings.get(row.matchObjectId)! });
    recentPublications.set(data, memory);
  }
  return readings;
}

export async function publishedPrediction(id: string, now = new Date()) {
  const data = await catalogue();
  const match = data.aliases.get(id);
  const original = data.originalMatches.get(id);
  if (!match || !original) return null;
  const reverse = !!original.opponentOrder[0] && original.opponentOrder[0] === match.opponentOrder[1]
    && original.opponentOrder[1] === match.opponentOrder[0];
  if (stateOf(match, now) === "upcoming") {
    const result = (await publishFor(data, [match], now)).get(match.id)!;
    if (!reverse || result.probability === null) return result;
    return { ...result, probability: 1 - result.probability, display: result.display ? [...result.display].reverse() : null,
      coverage: [...result.coverage].reverse(), recent: [...result.recent].reverse(),
      factors: result.factors.map((factor) => ({ ...factor, side: 1 - factor.side })) };
  }
  if (match.date) {
    const ids = data.members.get(match.id)?.map((item) => item.id) ?? [id];
    const stored = await prisma.esportsForecast.findMany({
      where: { matchObjectId: { in: ids }, capturedAt: { lt: match.date } },
      orderBy: { capturedAt: "desc" },
    });
    for (const record of stored) {
      const read = storedFor(reverse ? { ...match, opponentOrder: [match.opponentOrder[1], match.opponentOrder[0]] } : match, record);
      if (read) return read;
    }
  }
  return forecast(match, ratingsFor(data), now);
}

export async function forecastingBoard(scope: Scope, page: number, limit: number, now = new Date()) {
  const data = await catalogue();
  const upcoming = data.fixtures.filter((match) => inScope(match, scope) && stateOf(match, now) === "upcoming")
    .sort((a, b) => +a.date! - +b.date! || a.id.localeCompare(b.id));
  const selection = pageOf(upcoming, page, limit);
  const forecasts = await publishFor(data, selection.data, now);
  return { ...selection, data: selection.data.map((match) => ({ match: matchSummary(match, now), forecast: forecasts.get(match.id)! })) };
}

const reports = new WeakMap<Catalogue, ReturnType<typeof evaluate>>();

export async function forecastHistory(scope: Scope, page: number, limit: number, now = new Date()) {
  const data = await catalogue();
  const snapshots = await prisma.$queryRaw<Stored[]>`
    SELECT match_objectname AS "matchObjectId", version, captured_at AS "capturedAt",
      scheduled_at AS "scheduledAt", payload
    FROM (
      SELECT DISTINCT ON (match_objectname, scheduled_at) * FROM esports_forecasts
      WHERE captured_at < ${now}
      ORDER BY match_objectname, scheduled_at, captured_at DESC
    ) AS latest ORDER BY captured_at DESC
  `;
  const emitted = new Set<string>();
  const finished = snapshots.flatMap((snapshot) => {
    const match = data.aliases.get(snapshot.matchObjectId);
    if (!match || emitted.has(match.id) || !inScope(match, scope) || stateOf(match, now) !== "finished"
      || match.winner === null || match.walkover) return [];
    const read = storedFor(match, snapshot);
    if (!read || read.probability === null) return [];
    emitted.add(match.id);
    return [{ match: matchSummary(match, now), forecast: read, result: Number(match.winner === 0) }];
  });
  let report = reports.get(data);
  if (!report) {
    report = evaluate(data.fixtures, ratingsFor(data), now);
    reports.set(data, report);
  }
  return { ...pageOf(finished, page, limit), report,
    published: evaluatePublished(finished.map(({ forecast, result }) => ({ probability: forecast.probability!, result }))) };
}
