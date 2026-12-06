import { prisma } from "../../lib/prisma";
import { getRegionFromSeries } from "../../lib/region";
import { matchContext, matchSummary } from "../esports/calendar.service";
import { leagueLabel, textKey } from "../esports/competitions";
import { catalogue, resolveFixture } from "../esports/esports.repository";
import { stateOf, type Fixture } from "../esports/match-data";

export type MatchStatusFilter = "live" | "upcoming" | "finished";

async function legacySummaries(matches: Fixture[], now: Date) {
  const rows = matches.length ? await prisma.match.findMany({
    where: { objectname: { in: matches.map((match) => match.id) } },
    select: { objectname: true, series: true, match2opponents: true },
  }) : [];
  const raw = new Map(rows.map((match) => [match.objectname, match]));
  return matches.map((match) => {
    const row = raw.get(match.id);
    const summary = matchSummary(match, now);
    return {
      ...summary, region: match.league === "other" ? getRegionFromSeries(row?.series, match.tournament) : leagueLabel(match.league),
      status: match.sourceStatus, finished: summary.state === "finished", teams: match.opponents.map((team) => team.name),
      opponents: row?.match2opponents ?? null,
      teamLogos: summary.opponents.map(({ name, logourl, logodarkurl, textlesslogourl, textlesslogodarkurl }) =>
        ({ name, logourl, logodarkurl, textlesslogourl, textlesslogodarkurl })),
    };
  });
}

export async function listMatches({ statusFilter, team, region, take = 50 }: {
  statusFilter: MatchStatusFilter; team?: string; region?: string; take?: number;
}) {
  const now = new Date();
  const data = await catalogue();
  const wantedTeam = textKey(team ?? "");
  const teamKeys = new Set([...data.teamsByKey.values()].filter((item) => textKey(item.name) === wantedTeam).map((item) => item.key));
  const filtered = data.fixtures.filter((match) => stateOf(match, now) === statusFilter
    && (!region || [leagueLabel(match.league), match.league].some((value) => textKey(value) === textKey(region)))
    && (!team || match.opponents.some((opponent) => textKey(opponent.name) === wantedTeam || (opponent.key && teamKeys.has(opponent.key)))));
  if (statusFilter !== "finished") filtered.reverse();
  return legacySummaries(filtered.slice(0, take), now);
}

export async function getMatchDetail(objectname: string) {
  const data = await catalogue();
  const match = resolveFixture(data, objectname);
  if (!match) return null;
  const now = new Date();
  const context = matchContext(data, match);
  const [detail, ...headToHead] = await legacySummaries([match, ...context.headToHead], now);
  return {
    ...detail, headToHead,
    recentForm: Object.fromEntries(context.form.map((history, side) => [
      match.opponents[side].name, history.flatMap((entry) => {
        const key = match.opponentOrder[side];
        if (entry.winner === null) return [];
        return [{ matchId: entry.id, date: entry.date, tournament: entry.tournament,
          opponent: entry.opponents[entry.opponentOrder[0] === key ? 1 : 0].name,
          result: entry.opponentOrder[entry.winner] === key ? "win" : "loss" }];
      }),
    ])),
  };
}

export async function findObjectnamesInvolvingTeam(teamName: string, opts: { year?: number; finishedOnly?: boolean } = {}) {
  const data = await catalogue();
  const query = textKey(teamName);
  const team = [...data.teamsByKey.values()].find((item) => textKey(item.name) === query);
  const candidates = team ? data.teamMatches.get(team.key) ?? [] : data.fixtures.filter((match) => match.opponents.some((item) => textKey(item.name) === query));
  return candidates.filter((match) => (!opts.year || match.season === opts.year) && (!opts.finishedOnly || match.settled))
    .slice(0, 200).map((match) => match.id);
}
