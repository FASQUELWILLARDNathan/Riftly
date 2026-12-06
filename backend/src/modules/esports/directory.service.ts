import { prisma } from "../../lib/prisma";
import { publicTeam } from "../../lib/team-logos";
import { inScope, leagueDirectory, matchSummary, optionsFor, pageOf, type Scope } from "./calendar.service";
import { leagueLabel, textKey } from "./competitions";
import { catalogue, type Catalogue } from "./esports.repository";
import { availableAt, ratingFor, ratingTrend, ratingsFor } from "./forecast";
import { endOfDay, stateOf, type Fixture } from "./match-data";
import {
  breakdown, definitions, metricsFor, newestFirst, playerMetrics, playerTrend, seriesFor,
  teamMetrics, type Metric, type PlayerGame, type TeamSample,
} from "./stats";
import { scopedSamples } from "./samples";

type DirectoryOptions = { league?: string; q?: string; team?: string; role?: string; key?: string; page: number; limit: number };
type StatsOptions = Scope & { type: "players" | "teams"; role?: string; patch?: string; min: number; sort?: string;
  direction: "asc" | "desc"; page: number; limit: number; q?: string };
type ProfileScope = Scope & { patch?: string; role?: string };

function matchesSearch(query: string | undefined, ...labels: (string | null)[]) {
  const terms = textKey(query ?? "");
  return !terms || labels.some((label) => label && textKey(label).includes(terms));
}

export async function searchDirectory(query: string) {
  const data = await catalogue();
  const leagueMatches = leagueDirectory(data).filter((league) => matchesSearch(query, league.label, league.name, league.location));
  const teamMatches = [...data.teamsByKey.values()].filter((team) => matchesSearch(query, team.name, team.pagename))
    .sort((a, b) => Number(!a.league) - Number(!b.league) || a.name.localeCompare(b.name)).slice(0, 5);
  const playerMatches = [...data.playersByKey.values()].filter((player) => matchesSearch(query, player.name, player.fullName))
    .sort((a, b) => Number(b.rosterSource === "directory") - Number(a.rosterSource === "directory") || a.name.localeCompare(b.name)).slice(0, 5);
  return [
    ...leagueMatches.slice(0, 4).map((league) => ({ type: "league", key: league.code, name: league.label, context: league.location })),
    ...teamMatches.map((team) => ({ type: "team", key: team.key, name: team.name, context: team.league ? leagueLabel(team.league) : team.region })),
    ...playerMatches.map((player) => ({ type: "player", key: player.key, name: player.name, context: player.teamName })),
  ];
}

export async function teamDirectory(options: DirectoryOptions) {
  const data = await catalogue();
  const teams = [...data.teamsByKey.values()].filter((team) => (!options.key || team.key === options.key) && matchesSearch(options.q, team.name, team.pagename)
    && (!options.league || team.league === options.league));
  teams.sort((a, b) => Number(!a.league) - Number(!b.league) || a.name.localeCompare(b.name));
  const page = pageOf(teams, options.page, options.limit);
  return { ...page, data: page.data.map(publicTeam) };
}

export async function playerDirectory(options: DirectoryOptions) {
  const data = await catalogue();
  const players = [...data.playersByKey.values()].filter((player) => (!options.key || player.key === options.key) && matchesSearch(options.q, player.name, player.fullName)
    && (!options.league || player.league === options.league)
    && (!options.team || player.teamKey === options.team)
    && (!options.role || player.role === options.role));
  players.sort((a, b) => Number(b.rosterSource === "directory") - Number(a.rosterSource === "directory") || a.name.localeCompare(b.name));
  return pageOf(players, options.page, options.limit);
}

function activeScope(matches: Fixture[], filters: ProfileScope): ProfileScope {
  if (filters.season || filters.from || filters.to) return filters;
  const recent = matches.find((match) => match.season && match.date && match.settled && inScope(match, filters));
  return { ...filters, season: recent?.season ?? undefined };
}

function atEnd(matches: Fixture[], scope: ProfileScope, now: Date) {
  if (!scope.season && !scope.to) return +now;
  if (scope.to) return Math.min(+now, endOfDay(scope.to));
  const last = matches.find((match) => match.date && match.settled && inScope(match, scope));
  return Math.min(+now, last ? (availableAt(last) ?? +now) + 1 : +now);
}

function teamSample(data: Catalogue, team: string, matches: Fixture[], games: TeamSample["games"], scope: ProfileScope, end: number): TeamSample {
  const selected = scope.patch ? games.filter((game) => game.game.patch === scope.patch) : games;
  return {
    series: scope.patch ? [] : seriesFor(matches, team),
    games: selected, rating: scope.patch ? undefined : ratingFor(ratingsFor(data), team, end),
  };
}

function selectPlayerGames(games: PlayerGame[], scope: ProfileScope) {
  return games.filter((game) => (!scope.role || game.player.role === scope.role) && (!scope.patch || game.game.patch === scope.patch));
}

export async function leaderboard(options: StatsOptions, now = new Date()) {
  const data = await catalogue();
  const scope = activeScope(data.fixtures, options);
  const matches = data.fixtures.filter((match) => inScope(match, scope));
  const samples = await scopedSamples(data, scope);
  const measures = options.type === "players" ? definitions(playerMetrics) : definitions(teamMetrics);
  const rows: { key: string; name: string; context: string | null; metrics: Record<string, Metric> }[] = [];

  if (options.type === "players") {
    for (const [key, games] of samples.players) {
      const selected = selectPlayerGames(games, scope);
      if (!selected.length || selected.length < options.min) continue;
      const player = data.playersByKey.get(key);
      const recent = newestFirst(selected)[0];
      const name = player?.name ?? recent.player.name;
      if (!matchesSearch(options.q, name, player?.fullName ?? null)) continue;
      const teams = [...new Set(selected.map((game) => game.teamName))];
      rows.push({ key, name, context: teams.join(" · "), metrics: metricsFor(playerMetrics, selected) });
    }
  } else {
    const end = atEnd(matches, scope, now);
    const keys = new Set(matches.flatMap((match) => match.opponentOrder.flatMap((team) => team ? [team] : [])));
    for (const key of keys) {
      const team = data.teamsByKey.get(key);
      if (!team || !matchesSearch(options.q, team.name)) continue;
      const history = (data.teamMatches.get(key) ?? []).filter((match) => inScope(match, scope));
      const sample = teamSample(data, key, history, samples.teams.get(key) ?? [], scope, end);
      if (!sample.series.length && !sample.games.length) continue;
      const metrics = metricsFor(teamMetrics, sample);
      if ((metrics.games.value ?? 0) < options.min) continue;
      rows.push({ key, name: team.name, context: team.league ? leagueLabel(team.league) : team.region, metrics });
    }
  }
  const sort = measures.some((measure) => measure.id === options.sort) ? options.sort! : "games";
  rows.sort((a, b) => {
    const x = a.metrics[sort]?.value ?? null;
    const y = b.metrics[sort]?.value ?? null;
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.name.localeCompare(b.name);
    return (options.direction === "asc" ? x - y : y - x) || a.name.localeCompare(b.name);
  });
  return {
    ...pageOf(rows, options.page, options.limit), season: scope.season ?? null, definitions: measures, sort,
    options: { ...optionsFor(data.fixtures.filter((match) => inScope(match, { league: scope.league, season: scope.season }))),
      seasons: optionsFor(data.fixtures.filter((match) => inScope(match, { league: scope.league }))).seasons,
      patches: samples.patches },
  };
}

export async function teamProfile(key: string, filters: ProfileScope, now = new Date()) {
  const data = await catalogue();
  const team = data.teamsByKey.get(key);
  if (!team) return null;
  const all = data.teamMatches.get(key) ?? [];
  const scope = activeScope(all, filters);
  const scoped = all.filter((match) => inScope(match, scope));
  const sample = await scopedSamples(data, { ...scope, team: key });
  const matches = teamSample(data, key, scoped, sample.teams.get(key) ?? [], scope, atEnd(scoped, scope, now));
  const lineup = all.find((match) => match.date && match.settled && match.roster[match.opponentOrder.indexOf(key)].some((player) => player.role));
  const announced = [...data.playersByKey.values()].filter((player) => player.teamKey === key && player.rosterSource === "directory");
  const recorded = lineup?.roster[lineup.opponentOrder.indexOf(key)].map((player) => ({ ...player, key: data.resolvePlayer(player.page) })) ?? [];
  const history = seriesFor(all, key);
  const seasons = optionsFor(all).seasons.map((season) => {
    const seasonMatches = history.filter((entry) => entry.match.season === season);
    const wins = seasonMatches.filter((entry) => entry.result === "win").length;
    return { label: String(season), games: seasonMatches.length, wins, losses: seasonMatches.filter((entry) => entry.result === "loss").length,
      rate: seasonMatches.length ? wins / seasonMatches.length * 100 : null };
  });
  const upcoming = [...all].reverse().find((match) => stateOf(match, now) === "upcoming");
  const played = all.find((match) => stateOf(match, now) === "finished" && match.date);
  return {
    team: publicTeam(team), season: scope.season ?? null, seasons,
    roster: { players: announced.length ? announced.map(({ key, name, role }) => ({ key, name, role })) : recorded,
      date: announced.length ? null : lineup?.date ?? null, source: announced.length ? "directory" : recorded.length ? "lineup" : null },
    upcoming: upcoming ? matchSummary(upcoming, now) : null, latest: played ? matchSummary(played, now) : null,
    form: history.filter((entry) => entry.match.date).slice(0, 10).map(({ result, match }) => ({ result, match: matchSummary(match, now) })),
    history: scoped.slice(0, 18).map((match) => matchSummary(match, now)),
    stats: { definitions: definitions(teamMetrics), metrics: metricsFor(teamMetrics, matches), patches: sample.patches },
    elo: ratingTrend(ratingsFor(data), key, atEnd(scoped, scope, now)),
    champions: breakdown(matches.games.flatMap((game) => [...new Set(game.side.champions.length ? game.side.champions
      : game.side.players.flatMap((player) => player.champion ?? []))].map((champion) => ({ ...game, champion }))),
    (entry) => entry.champion).slice(0, 30),
  };
}

export async function playerProfile(key: string, filters: ProfileScope) {
  const data = await catalogue();
  const player = data.playersByKey.get(key);
  if (!player) return null;
  const all = data.playerMatches.get(key) ?? [];
  const scope = activeScope(all, filters);
  const sample = await scopedSamples(data, { ...scope, player: key });
  const games = selectPlayerGames(sample.players.get(key) ?? [], scope);
  const history = new Map<string, { season: number | null; teamKey: string; teamName: string; role: string | null; series: number }>();
  const playerIs = (page: string) => data.resolvePlayer(page) === key;
  for (const match of all) {
    match.opponents.forEach((opponent, side) => {
      const recorded = match.roster[side].find((item) => playerIs(item.page));
      if (!opponent.key || !recorded || !match.settled) return;
      const stint = JSON.stringify([match.season, opponent.key, recorded.role]);
      const entry = history.get(stint) ?? { season: match.season, teamKey: opponent.key, teamName: opponent.name, role: recorded.role, series: 0 };
      entry.series++;
      history.set(stint, entry);
    });
  }
  const minimum = 3;
  return {
    player, season: scope.season ?? null, seasons: optionsFor(all).seasons, history: [...history.values()],
    stats: { definitions: definitions(playerMetrics), metrics: metricsFor(playerMetrics, games), patches: sample.patches },
    champions: breakdown(games, (game) => game.player.champion), trend: playerTrend(games),
    splits: {
      minimum, roles: breakdown(games, (game) => game.player.role, minimum),
      sides: breakdown(games, (game) => game.side.side, minimum),
      patches: breakdown(games, (game) => game.game.patch, minimum),
      phases: breakdown(games, (game) => game.match.phaseLabel, minimum),
    },
    recent: newestFirst(games).slice(0, 18).map(({ match, game, player, teamKey, teamName, won }) => ({
      matchId: match.id, date: match.date, number: game.number, tournament: match.tournament, patch: game.patch,
      teamKey, teamName, role: player.role, champion: player.champion, won, kills: player.kills, deaths: player.deaths, assists: player.assists,
    })),
  };
}

export async function comparison(type: "teams" | "players", first: string, second: string, filters: ProfileScope, now = new Date()) {
  const data = await catalogue();
  const scope = activeScope(data.fixtures, filters);
  const definitionsOf = type === "teams" ? definitions(teamMetrics) : definitions(playerMetrics);
  const entries = await Promise.all([first, second].map(async (key) => {
    if (type === "players") {
      const player = data.playersByKey.get(key);
      if (!player) return null;
      const samples = await scopedSamples(data, { ...scope, player: key });
      return { key, name: player.name, metrics: metricsFor(playerMetrics, selectPlayerGames(samples.players.get(key) ?? [], scope)) };
    }
    const team = data.teamsByKey.get(key);
    if (!team) return null;
    const samples = await scopedSamples(data, { ...scope, team: key });
    const matches = (data.teamMatches.get(key) ?? []).filter((match) => inScope(match, scope));
    const sample = teamSample(data, key, matches, samples.teams.get(key) ?? [], scope, atEnd(data.fixtures, scope, now));
    return { key, name: team.name, metrics: metricsFor(teamMetrics, sample) };
  }));
  return entries.every(Boolean) ? { entries, definitions: definitionsOf, scope } : null;
}

function bracketFor(matches: Fixture[], now: Date) {
  const brackets = new Map<string, { id: string; label: string; items: ReturnType<typeof matchSummary>[]; rounds: number[] }>();
  for (const match of matches) {
    if (!match.bracket) continue;
    const bracket = brackets.get(match.bracket.id) ?? { id: match.bracket.id,
      label: match.section ?? match.phaseLabel ?? match.tournament ?? "Bracket", items: [], rounds: [] };
    bracket.items.push(matchSummary(match, now));
    bracket.rounds.push(match.bracket.round);
    brackets.set(match.bracket.id, bracket);
  }
  return [...brackets.values()].map(({ id, label, items, rounds }) => {
    const matchIds = new Set(items.map((item) => item.id));
    const byId = new Map(matches.filter((match) => match.sourceId && matchIds.has(match.id)).map((match) => [match.sourceId, match.id]));
    const byRound = new Map<number, typeof items>();
    items.forEach((item, index) => {
      const round = rounds[index];
      const column = byRound.get(round) ?? [];
      column.push(item);
      byRound.set(round, column);
    });
    const bracketData = new Map(matches.filter((match) => matchIds.has(match.id)).map((match) => [match.id, match.bracket!]));
    return { id, label, rounds: [...byRound].sort(([a], [b]) => a - b).map(([round, group]) => ({
      round, matches: group.sort((a, b) => bracketData.get(a.id)!.order - bracketData.get(b.id)!.order)
        .map((item) => ({ ...item, previous: bracketData.get(item.id)!.previous.flatMap((parent) => byId.get(parent) ?? []) })),
    })) };
  });
}

function standingsFor(matches: Fixture[]) {
  const groupRows = new Map<string, Map<string, { key: string; name: string; wins: number; losses: number; draws: number; gamesWon: number; gamesLost: number; gameScores: number }>>();
  for (const match of matches) {
    if (!match.settled || (match.winner === null && !match.drawn) || (match.phase !== "regular" && match.phase !== "groups")
      || match.rawStatus === "cancelled" || match.rawStatus === "postponed") continue;
    const group = [match.tournament, match.phase === "groups" ? match.section : null].filter(Boolean).join(" · ");
    const positions = groupRows.get(group) ?? new Map();
    groupRows.set(group, positions);
    for (const [index, team] of match.opponents.entries()) {
      if (!team.key) continue;
      const row = positions.get(team.key) ?? { key: team.key, name: team.name, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, gameScores: 0 };
      if (match.drawn) row.draws++;
      else if (match.winner === index) row.wins++;
      else row.losses++;
      const other = match.opponents[1 - index];
      if (!match.walkover && team.score !== null && other.score !== null && team.score + other.score > 0) {
        row.gamesWon += team.score;
        row.gamesLost += other.score;
        row.gameScores++;
      }
      positions.set(team.key, row);
    }
  }
  return [...groupRows].map(([label, positions]) => ({ label, rows: [...positions.values()]
    .sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name))
    .map(({ gameScores, ...row }) => ({ ...row, rank: null, gamesWon: gameScores ? row.gamesWon : null, gamesLost: gameScores ? row.gamesLost : null })) }));
}

export async function leagueHub(code: string, filters: Scope, now = new Date()) {
  const data = await catalogue();
  const league = leagueDirectory(data).find((item) => item.code === code);
  if (!league) return null;
  const all = data.fixtures.filter((match) => match.league === code);
  const season = filters.season ?? all.find((match) => match.phase !== "qualifiers" && match.settled)?.season ?? league.seasons[0];
  const scope = { ...filters, league: code, season };
  const matches = all.filter((match) => inScope(match, scope));
  const official = season ? await prisma.esportsStanding.findUnique({
    where: { league_season_split_phase: { league: code, season, split: filters.split ?? "", phase: filters.phase ?? "" } },
  }) : null;
  const teams = new Set(matches.flatMap((match) => match.opponentOrder.flatMap((team) => team ? [team] : [])));
  return {
    league, season: season ?? null,
    options: { ...optionsFor(all.filter((match) => !season || match.season === season)), seasons: league.seasons },
    teams: [...teams].flatMap((key) => {
      const team = data.teamsByKey.get(key);
      return team ? [publicTeam(team)] : [];
    }).sort((a, b) => a.name.localeCompare(b.name)),
    next: matches.filter((match) => stateOf(match, now) === "upcoming" || stateOf(match, now) === "live")
      .reverse().slice(0, 5).map((match) => matchSummary(match, now)),
    results: matches.filter((match) => stateOf(match, now) === "finished").slice(0, 5).map((match) => matchSummary(match, now)),
    standings: official ? { source: official.source, official: true, observedAt: official.observedAt, groups: official.rows }
      : { source: "Liquipedia", official: false, observedAt: null, groups: standingsFor(matches) },
    brackets: bracketFor(matches, now), matchCount: matches.length,
  };
}
