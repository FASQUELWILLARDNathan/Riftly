import { gameRows, type Catalogue } from "./esports.repository";
import { inScope, type Scope } from "./calendar.service";
import { gamesOf } from "./games";
import type { PlayerGame, TeamGame } from "./stats";

type Samples = { teams: Map<string, TeamGame[]>; players: Map<string, PlayerGame[]>; patches: string[] };
type StatsScope = Scope & { team?: string; player?: string };
const sampleCache = new WeakMap<Catalogue, Map<string, Promise<Samples>>>();

export function scopedSamples(data: Catalogue, scope: StatsScope) {
  const stored = sampleCache.get(data) ?? new Map<string, Promise<Samples>>();
  const key = JSON.stringify([scope.league, scope.season, scope.split, scope.phase, scope.from, scope.to, scope.team, scope.player]);
  const cached = stored.get(key);
  if (cached) return cached;
  if (stored.size >= 12) stored.delete(stored.keys().next().value!);
  const read = loadSamples(data, scope).catch((error) => {
    stored.delete(key);
    throw error;
  });
  stored.set(key, read);
  sampleCache.set(data, stored);
  return read;
}

async function loadSamples(data: Catalogue, scope: StatsScope): Promise<Samples> {
  const all = scope.player ? data.playerMatches.get(scope.player) ?? []
    : scope.team ? data.teamMatches.get(scope.team) ?? [] : data.fixtures;
  const matches = all.filter((match) => inScope(match, scope) && match.settled && !match.walkover
    && match.rawStatus !== "cancelled" && match.rawStatus !== "postponed" && match.gameCount > 0);
  const byDataId = new Map(matches.map((match) => [match.dataId, match]));
  const teams = new Map<string, TeamGame[]>();
  const players = new Map<string, PlayerGame[]>();
  const patches = new Set<string>();
  await gameRows(matches, (rows) => {
    for (const row of rows) {
      const match = byDataId.get(row.objectname);
      if (!match) continue;
      for (const game of gamesOf(match, row.match2games, data.originalMatches.get(row.objectname))) {
        if (game.winner === null) continue;
        if (game.patch) patches.add(game.patch);
        game.sides.forEach((side, index) => {
          const team = match.opponents[index];
          if (!team.key || (scope.team && scope.team !== team.key)) return;
          const observation = { match, game, side, opposite: game.sides[1 - index], won: game.winner === index };
          if (!scope.player) {
            const list = teams.get(team.key) ?? [];
            list.push(observation);
            teams.set(team.key, list);
          }
          for (const player of side.players) {
            const key = data.resolvePlayer(player.page);
            if (scope.player && scope.player !== key) continue;
            const list = players.get(key) ?? [];
            list.push({ ...observation, player, teamKey: team.key, teamName: team.name });
            players.set(key, list);
          }
        });
      }
    }
  });
  return { teams, players, patches: [...patches].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })) };
}
