import { performance } from "node:perf_hooks";
import { prisma } from "../lib/prisma";
import { leagueDirectory } from "../modules/esports/calendar.service";
import { readCatalogue } from "../modules/esports/esports.repository";
import { evaluate, ratingsFor } from "../modules/esports/forecast";
import { stateOf } from "../modules/esports/match-data";

async function main() {
  const current = new Date();
  const start = performance.now();
  const data = await readCatalogue();
  const catalogMs = Math.round(performance.now() - start);
  const coverage = leagueDirectory(data).flatMap((league) => league.seasons.map((season) => {
    const fixtures = data.fixtures.filter((match) => match.season === season && match.league === league.code);
    return { ligue: league.label, saison: season, source: [...new Set(fixtures.map((match) => match.source))].join(", "),
      series: fixtures.length, resultats: fixtures.filter((match) => stateOf(match, current) === "finished").length,
      aVenir: fixtures.filter((match) => stateOf(match, current) === "upcoming").length,
      compositions: fixtures.filter((match) => match.roster.some((roster) => roster.length)).length };
  }));
  console.table(coverage);
  console.log(JSON.stringify({ catalogMs, teams: data.teamsByKey.size, players: data.playersByKey.size,
    fixtures: data.fixtures.length, latestDated: data.fixtures.find((match) => match.date)?.date,
    model: evaluate(data.fixtures, ratingsFor(data), current),
  }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
