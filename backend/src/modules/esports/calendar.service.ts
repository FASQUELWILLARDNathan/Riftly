import { publicAssetUrl } from "../../lib/assets";
import { publicTeam } from "../../lib/team-logos";
import { prisma } from "../../lib/prisma";
import { leagueLabel, leagues, phases } from "./competitions";
import { array, calendarTimezone, dayOf, record, stateOf, text, url, type Fixture, type MatchState } from "./match-data";
import { catalogue, gameDetailRows, resolveFixture, type Catalogue } from "./esports.repository";
import { gamesOf, publicGame } from "./games";
import { availableAt } from "./forecast";

export interface Scope {
  league?: string;
  season?: number;
  split?: string;
  phase?: string;
  from?: string;
  to?: string;
}

export type ListOptions = Scope & { team?: string; status: MatchState | "all"; page: number; limit: number };

export function inScope(match: Fixture, scope: Scope) {
  return (!scope.league || match.league === scope.league)
    && (!scope.season || match.season === scope.season)
    && (!scope.split || match.split === scope.split)
    && (!scope.phase || match.phase === scope.phase)
    && (!scope.from || (!!match.day && match.day >= scope.from))
    && (!scope.to || (!!match.day && match.day <= scope.to));
}

export function optionsFor(matches: Fixture[]) {
  const seasons = new Set<number>();
  const splits = new Map<string, string>();
  const stage = new Set<string>();
  for (const match of matches) {
    if (match.season) seasons.add(match.season);
    if (match.split) splits.set(match.split, match.splitLabel ?? match.split);
    if (match.phase) stage.add(match.phase);
  }
  return {
    seasons: [...seasons].sort((a, b) => b - a),
    splits: [...splits].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
    phases: [...stage].map((value) => ({ value, label: phases[value] })),
  };
}

export function pageOf<T>(items: T[], page: number, limit: number) {
  return { data: items.slice((page - 1) * limit, page * limit),
    pagination: { total: items.length, page, limit, pages: Math.ceil(items.length / limit) } };
}

export function matchSummary(match: Fixture, now: Date) {
  return {
    id: match.id, date: match.date, day: match.day, datePrecision: match.precision,
    league: match.league, leagueLabel: leagueLabel(match.league), season: match.season,
    split: match.split, splitLabel: match.splitLabel, phase: match.phase, phaseLabel: match.phaseLabel,
    section: match.section, tournament: match.tournament, bestOf: match.bestOf, patch: match.patch,
    state: stateOf(match, now), winner: match.winner === null ? null : String(match.winner + 1),
    drawn: match.drawn, walkover: match.walkover, opponents: match.opponents.map(publicTeam),
    source: match.source,
  };
}

export function leagueDirectory(data: Catalogue) {
  const byLeague = new Map<string, Fixture[]>();
  for (const fixture of data.fixtures) {
    const matches = byLeague.get(fixture.league) ?? [];
    matches.push(fixture);
    byLeague.set(fixture.league, matches);
  }
  return leagues.flatMap((league) => {
    const matches = byLeague.get(league.code) ?? [];
    if (league.kind === "international" && !matches.length) return [];
    const item = matches.find((match) => match.iconurl && match.phase !== "qualifiers") ?? matches.find((match) => match.iconurl);
    return [{ ...league, seasons: optionsFor(matches).seasons, matches: matches.length,
      icon: publicAssetUrl(item?.iconurl ?? null), iconDark: publicAssetUrl(item?.icondarkurl ?? null) }];
  });
}

interface Media {
  label: string;
  url: string;
}

export function mediaFrom(row?: { stream: unknown; links: unknown; vod: string | null }) {
  if (!row) return { streams: [], vods: [] };
  const streams = new Map<string, Media>();
  const vods = new Map<string, Media>();
  for (const [platform, link] of Object.entries(record(row.stream))) {
    const service = platform.split("_")[0];
    const channel = text(link);
    if (!channel) continue;
    const handle = /^[a-z0-9_@.-]+$/i.test(channel);
    const href = url(channel) ?? (handle && service === "twitch" ? `https://www.twitch.tv/${channel.replace(/^@/, "")}`
      : handle && service === "youtube" ? `https://www.youtube.com/@${channel.replace(/^@/, "")}` : null);
    if (href && !streams.has(href)) streams.set(href, { label: service === "youtube" ? "YouTube" : service === "twitch" ? "Twitch" : service, url: href });
  }
  const seriesVod = url(row.vod);
  if (seriesVod) vods.set(seriesVod, { label: "Replay de la série", url: seriesVod });
  const links = Array.isArray(row.links) ? array(row.links).map((value) => [text(record(value).type) ?? "", record(value).url] as const)
    : Object.entries(record(row.links));
  for (const [kind, link] of links) {
    const href = url(link);
    if (!href) continue;
    if (/vod|replay/.test(kind)) vods.set(href, { label: "Replay", url: href });
    if (/stream|broadcast/.test(kind)) streams.set(href, { label: "Diffusion", url: href });
  }
  return { streams: [...streams.values()], vods: [...vods.values()] };
}

export async function listCalendar(options: ListOptions, now = new Date()) {
  const database = await catalogue();
  const fixtures = (options.team ? database.teamMatches.get(options.team) ?? [] : database.fixtures);
  const scoped = fixtures.filter((match) => inScope(match, options));
  const matches = scoped.filter((match) => options.status === "all" || stateOf(match, now) === options.status);
  if (options.status === "upcoming" || options.status === "live" || (options.status === "all" && options.from)) {
    matches.sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) || a.id.localeCompare(b.id));
  }
  const result = pageOf(matches, options.page, options.limit);
  const ids = [...new Set(result.data.flatMap((match) => [
    match.id, match.dataId, ...(database.members.get(match.id)?.map((member) => member.id) ?? []),
  ]))];
  const media = ids.length ? await prisma.match.findMany({
    where: { objectname: { in: ids } }, select: { objectname: true, stream: true, links: true, vod: true },
  }) : [];
  const byId = new Map(media.map((row) => [row.objectname, row]));
  return {
    ...result,
    timezone: calendarTimezone,
    options: {
      ...optionsFor(fixtures.filter((match) => inScope(match, { league: options.league, season: options.season }))),
      seasons: optionsFor(fixtures.filter((match) => inScope(match, { league: options.league }))).seasons,
    },
    data: result.data.map((match) => {
      const members = database.members.get(match.id) ?? [];
      const rows = [...new Set([match.dataId, ...members.map((source) => source.id)])].map((id) => mediaFrom(byId.get(id)));
      const unique = (links: Media[]) => [...new Map(links.map((link) => [link.url, link])).values()];
      return { ...matchSummary(match, now), streams: unique(rows.flatMap((row) => row.streams)), vods: unique(rows.flatMap((row) => row.vods)) };
    }),
  };
}

export async function homeDashboard(now = new Date()) {
  const data = await catalogue();
  const today = dayOf(now);
  const exact = data.fixtures.filter((match) => match.day === today);
  const live = data.fixtures.filter((match) => stateOf(match, now) === "live");
  const next = new Map<string, Fixture[]>();
  const results = new Map<string, Fixture[]>();
  for (const match of data.fixtures) {
    if (!match.day || match.day > today) continue;
    if (stateOf(match, now) !== "finished" || (!results.has(match.day) && results.size >= 3)) continue;
    const list = results.get(match.day) ?? [];
    list.push(match);
    results.set(match.day, list);
  }
  for (const match of [...data.fixtures].reverse()) {
    if (!match.day || match.day <= today || stateOf(match, now) !== "upcoming") continue;
    if (!next.has(match.day) && next.size >= 4) break;
    const list = next.get(match.day) ?? [];
    list.push(match);
    next.set(match.day, list);
  }
  const section = ([day, matches]: [string, Fixture[]]) => ({ day, total: matches.length, matches: matches.slice(0, 5).map((match) => matchSummary(match, now)) });
  return {
    timezone: calendarTimezone, today: section([today, [...exact].reverse()]),
    live: live.slice(0, 8).map((match) => matchSummary(match, now)),
    next: Array.from(next, section), results: Array.from(results, section),
    leagues: leagueDirectory(data),
  };
}

export function matchContext(data: Catalogue, match: Fixture) {
  const canonical = data.aliases.get(match.id);
  const cutoff = Math.min(Date.now(), match.date?.getTime() ?? 0);
  const before = (past: Fixture) => past.id !== canonical?.id && past.settled && past.rawStatus !== "cancelled" && past.rawStatus !== "postponed"
    && (availableAt(past) ?? Infinity) < cutoff;
  const [a, b] = match.opponentOrder;
  const first = a ? (data.teamMatches.get(a) ?? []).filter(before) : [];
  const second = b ? (data.teamMatches.get(b) ?? []).filter(before) : [];
  return {
    headToHead: b ? first.filter((past) => past.opponentOrder.includes(b)).slice(0, 10) : [],
    form: [first.slice(0, 10), second.slice(0, 10)],
    lineups: [first.find((past) => past.roster[past.opponentOrder.indexOf(a)].length), second.find((past) => past.roster[past.opponentOrder.indexOf(b)].length)],
  };
}

export async function esportsMatch(id: string, now = new Date()) {
  const data = await catalogue();
  const match = resolveFixture(data, id);
  if (!match) return null;
  const canonical = data.aliases.get(id)!;
  const members = data.members.get(canonical.id) ?? [];
  const rows = await gameDetailRows(members.length ? members : [match]);
  const games = gamesOf(match, rows.find((row) => row.objectname === match.dataId)?.match2games, data.originalMatches.get(match.dataId));
  const context = matchContext(data, match);
  const media = rows.map(mediaFrom);
  const unique = (links: Media[]) => [...new Map(links.map((link) => [link.url, link])).values()];
  return {
    ...matchSummary(match, now),
    streams: unique(media.flatMap((row) => row.streams)), vods: unique(media.flatMap((row) => row.vods)),
    lineups: match.roster.map((roster) => roster.map((player) => ({ ...player, key: data.resolvePlayer(player.page) }))),
    games: games.map((game) => publicGame(game, data.resolvePlayer)),
    headToHead: context.headToHead.map((past) => matchSummary(past, now)),
    form: context.form.map((list, side) => list.map((past) => ({
      ...matchSummary(past, now), result: past.drawn ? "draw"
        : past.winner === null ? null : past.opponentOrder[past.winner] === match.opponentOrder[side] ? "win" : "loss",
    }))),
    previousLineups: context.lineups.map((past, side) => {
      const team = match.opponentOrder[side];
      return past ? { matchId: past.id, date: past.date, players: past.roster[past.opponentOrder.indexOf(team)]
        .map((player) => ({ ...player, key: data.resolvePlayer(player.page) })) } : null;
    }),
  };
}
