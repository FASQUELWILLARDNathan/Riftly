import { competitionOf, textKey } from "./competitions";
import type { Logos } from "../../lib/team-logos";

export type JsonRecord = Record<string, unknown>;
export const record = (value: unknown): JsonRecord => value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
export function array(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
export const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : null;
export function number(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
export function nonNegative(value: unknown) {
  const parsed = number(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
}
export const flag = (value: unknown) => value === true || value === "true" || value === 1 || value === "1";
export const position = (value: unknown): 0 | 1 | null => String(value) === "1" ? 0 : String(value) === "2" ? 1 : null;

export const roles: Record<string, string> = { top: "Top", jungle: "Jungle", mid: "Mid", bot: "Bot", support: "Support" };
const roleAliases: Record<string, string> = { middle: "mid", bottom: "bot", adc: "bot", sup: "support", jgl: "jungle" };
export function roleOf(value: unknown) {
  const key = textKey(text(value) ?? "");
  const role = roleAliases[key] ?? key;
  return Object.hasOwn(roles, role) ? role : null;
}

export const calendarTimezone = "Europe/Paris";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: calendarTimezone, year: "numeric", month: "2-digit", day: "2-digit" });
export const dayOf = (date: Date) => dayFormat.format(date);
export const dayMs = 86_400_000;

const timezoneOffset = new Intl.DateTimeFormat("en", { timeZone: calendarTimezone, timeZoneName: "longOffset" });
export function endOfDay(day: string) {
  const midnight = new Date(Date.parse(`${day}T00:00:00Z`) + dayMs);
  const offset = timezoneOffset.formatToParts(midnight).find((part) => part.type === "timeZoneName")?.value;
  const hours = offset?.match(/GMT([+-]\d{2}):(\d{2})/);
  const minutes = hours ? Number(hours[1]) * 60 + Math.sign(Number(hours[1])) * Number(hours[2]) : 0;
  return +midnight - minutes * 60_000;
}

export function knownDate(value: unknown) {
  if (typeof value !== "string" || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(+date) ? date : null;
}

export function url(value: unknown) {
  const raw = text(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

export interface TeamRecord extends Logos {
  pageid: number;
  name: string;
  pagename: string;
  template: string | null;
  region: string | null;
  status: string | null;
  competition: string | null;
}

export function teamLookup(teams: TeamRecord[]) {
  const byPage = uniqueAliases(teams, (team) => [team.pagename]);
  const byTemplate = uniqueAliases(teams, (team) => [team.template]);
  const byName = uniqueAliases(teams, (team) => [team.name]);
  return (page: string | null, template: string | null, name: string | null) =>
    (page ? byPage.get(textKey(page)) : null)
    ?? (template ? byTemplate.get(textKey(template)) : null)
    ?? (name ? byName.get(textKey(name)) : null) ?? null;
}

export function uniqueAliases<T>(values: T[], aliases: (value: T) => (string | null)[]) {
  const result = new Map<string, T | null>();
  for (const value of values) {
    for (const alias of aliases(value)) {
      if (!alias) continue;
      const key = textKey(alias);
      if (!result.has(key)) result.set(key, value);
      else if (result.get(key) !== value) result.set(key, null);
    }
  }
  return result;
}

export type MatchState = "upcoming" | "live" | "finished" | "postponed" | "cancelled" | "unconfirmed";
export type DatePrecision = "confirmed" | "indicative" | "day" | "unknown";

export interface ScheduleOverride {
  startsAt: Date | null;
  datePrecision: string;
  status: string | null;
  fixtureId: string | null;
  source: string;
  observedAt?: Date;
}

export interface MatchRow {
  objectname: string;
  match2id: string | null;
  match2bracketid: string | null;
  pagename: string | null;
  tournament: string | null;
  series: string | null;
  section: string | null;
  date: Date | null;
  dateexact: boolean | null;
  firstDateExact: string | null;
  localDate: string | null;
  status: string | null;
  finished: boolean | null;
  winner: string | null;
  walkover: string | null;
  resulttype: string | null;
  bestof: number | null;
  patch: string | null;
  gameCount: number;
  bracket: unknown;
  opponents: unknown;
  iconurl: string | null;
  icondarkurl: string | null;
  endedAt: string | null;
}

export type Opponent = Logos & {
  key: string | null;
  id: number | null;
  name: string;
  score: number | null;
  status: string | null;
};

export type Fixture = ReturnType<typeof normalizeMatch>;

export function rosterOf(value: unknown) {
  return array(value).flatMap((entry) => {
    const player = record(entry);
    const page = text(player.name);
    return page ? [{ page, name: text(player.displayname) ?? page.replaceAll("_", " "),
      role: roleOf(player.role ?? record(player.extradata).role) }] : [];
  });
}

const dateRanks: Record<DatePrecision, number> = { unknown: 0, day: 1, indicative: 2, confirmed: 3 };

function sourceState(value: string | null) {
  const state = textKey(value ?? "");
  if (["live", "ongoing", "in progress", "in_progress", "inprogress", "started", "running"].includes(state)) return "live";
  if (["complete", "completed", "finished", "final", "ended"].includes(state)) return "finished";
  if (["postponed", "delayed", "rescheduled"].includes(state)) return "postponed";
  if (["cancelled", "canceled", "abandoned", "void"].includes(state)) return "cancelled";
  return null;
}

function opponentOf(value: unknown, resolve: ReturnType<typeof teamLookup>): Opponent {
  const opponent = record(value);
  const template = record(opponent.teamtemplate);
  const name = text(template.name) ?? text(opponent.name) ?? "À déterminer";
  const page = text(template.page);
  const templateName = text(opponent.template);
  const known = /^(tbd|tba|bye|unknown|n\/a|à déterminer|winner of|loser of)\b/i.test(name) ? null : name;
  const team = known ? resolve(page, templateName, known) : null;
  const pageKey = textKey(page ?? known ?? "");
  return {
    key: team ? String(team.pageid) : known && pageKey ? `wiki:${pageKey}` : null,
    id: team?.pageid ?? null,
    name: known ?? "À déterminer",
    score: nonNegative(opponent.score),
    status: text(opponent.status),
    logourl: team?.logourl ?? null,
    logodarkurl: team?.logodarkurl ?? null,
    textlesslogourl: team?.textlesslogourl ?? null,
    textlesslogodarkurl: team?.textlesslogodarkurl ?? null,
  };
}

export function normalizeMatch(row: MatchRow, resolve: ReturnType<typeof teamLookup>, override?: ScheduleOverride) {
  const raw = array(row.opponents);
  const opponents = [opponentOf(raw[0], resolve), opponentOf(raw[1], resolve)] as const;
  const bracket = record(row.bracket);
  const coordinates = record(bracket.coordinates);
  const competition = competitionOf({ ...row, bracketType: text(bracket.type) });
  const date = override ? override.startsAt : row.date;
  const midnight = !!date && (date.toISOString().slice(11, 19) === "00:00:00"
    || Boolean(row.localDate?.startsWith(date.toISOString().slice(0, 4)) && row.localDate.endsWith(" 00:00:00")));
  const precision: DatePrecision = !date ? "unknown"
    : override?.datePrecision === "day" ? "day"
    : override?.datePrecision === "confirmed" || row.dateexact ? "confirmed"
    : midnight ? "day"
    : flag(row.firstDateExact) ? "confirmed" : "indicative";
  const walkover = Boolean(text(row.walkover)) || textKey(row.resulttype ?? "") === "default";
  const declared = position(row.winner);
  const bestOf = row.bestof && row.bestof > 0 ? row.bestof : null;
  const scores = opponents.map((opponent) => opponent.score);
  const [a, b] = scores;
  const clinched = bestOf && bestOf % 2 === 1 && a !== null && b !== null && a !== b
    && Math.max(a, b) === Math.floor(bestOf / 2) + 1;
  const drawn = row.winner === "0" || textKey(row.resulttype ?? "") === "draw";
  const rawStatus = sourceState(override?.status ?? row.status);
  const winner = drawn ? null : declared ?? (clinched ? (a! > b! ? 0 : 1) : null);
  const settled = rawStatus === "finished" || Boolean(row.finished) || declared !== null || drawn || walkover
    || (Boolean(clinched) && rawStatus !== "live" && row.gameCount > 0);
  return {
    ...competition,
    id: row.objectname,
    dataId: row.objectname,
    sourceId: text(row.match2id),
    fixtureId: override?.fixtureId ? `${override.source}:${override.fixtureId}` : null,
    source: override?.source ?? "Liquipedia",
    overrideAt: override?.observedAt ?? null,
    opponentOrder: [opponents[0].key, opponents[1].key],
    opponents,
    roster: [rosterOf(record(raw[0]).match2players), rosterOf(record(raw[1]).match2players)],
    date,
    precision,
    day: date ? dayOf(date) : null,
    sourceStatus: row.status,
    rawStatus,
    settled,
    winner,
    drawn,
    walkover,
    bestOf,
    tournament: text(row.tournament),
    section: text(row.section),
    patch: text(row.patch),
    iconurl: url(row.iconurl),
    icondarkurl: url(row.icondarkurl),
    gameCount: row.gameCount,
    endedAt: knownDate(row.endedAt),
    bracket: text(bracket.type) === "bracket" && row.match2bracketid ? {
      id: row.match2bracketid,
      round: number(coordinates.roundIndex) ?? 0,
      order: number(coordinates.matchIndexInRound) ?? 0,
      previous: [text(bracket.toupper), text(bracket.tolower)].filter((previous): previous is string => !!previous),
    } : null,
  };
}

export function stateOf(match: Fixture, now: Date): MatchState {
  if (match.rawStatus === "cancelled" || match.rawStatus === "postponed") return match.rawStatus;
  if (match.settled) return "finished";
  if (match.rawStatus === "live" && match.date && match.precision === "confirmed"
    && +now >= +match.date && +now - +match.date < dayMs) return "live";
  if (!match.date) return "unconfirmed";
  const future = match.precision === "day" ? match.day! >= dayOf(now) : +match.date > +now;
  return future ? "upcoming" : "unconfirmed";
}

function pairing(match: Fixture) {
  return match.opponentOrder.every(Boolean) && match.opponentOrder[0] !== match.opponentOrder[1]
    ? [...match.opponentOrder].sort().join("|") : null;
}

export function calendarFixtures(matches: Fixture[]) {
  const groups = new Map<string, Fixture[]>();
  for (const match of matches) {
    const key = match.sourceId ? `id:${match.sourceId}` : `row:${match.id}`;
    const group = groups.get(key);
    if (!group) groups.set(key, [match]);
    else group.push(match);
  }

  const consolidated: Fixture[][] = [];
  for (const group of groups.values()) {
    // Both rows must name the same teams when both identities are known.
    const pairs = new Set(group.map(pairing).filter(Boolean));
    if (pairs.size > 1) consolidated.push(...group.map((match) => [match]));
    else consolidated.push(group);
  }

  const bySlot = new Map<string, Fixture[][]>();
  const bySourceFixture = new Map<string, Fixture[][]>();
  for (const group of consolidated) {
    for (const fixtureId of new Set(group.flatMap((match) => match.fixtureId ?? []))) {
      const entries = bySourceFixture.get(fixtureId) ?? [];
      entries.push(group);
      bySourceFixture.set(fixtureId, entries);
    }
    const match = group[0];
    const teams = pairing(match);
    // A numbered match slot identifies a single fixture. General week, round and group labels do not.
    if (!teams || !match.day || !match.tournament || !match.section || !match.bestOf
      || !/^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|\d+(?:st|nd|rd|th)?) (?:showmatch|match)\b/i.test(match.section)) continue;
    const key = JSON.stringify([textKey(match.tournament), textKey(match.section), match.day, match.bestOf, teams]);
    const entries = bySlot.get(key) ?? [];
    entries.push(group);
    bySlot.set(key, entries);
  }

  const duplicates = new Set<Fixture[]>();
  for (const entries of bySourceFixture.values()) {
    const active = entries.filter((group) => !duplicates.has(group));
    if (active.length < 2) continue;
    const pairs = new Set(active.flat().map(pairing).filter(Boolean));
    if (pairs.size > 1) continue;
    const [first, ...others] = active;
    for (const duplicate of others) {
      first.push(...duplicate);
      duplicates.add(duplicate);
    }
  }
  for (const entries of bySlot.values()) {
    if (entries.length !== 2 || entries.some((group) => duplicates.has(group))) continue;
    const [first, second] = entries;
    const rank = (group: Fixture[]) => Math.max(...group.map((match) => dateRanks[match.precision]));
    if (rank(first) === rank(second) || Math.min(rank(first), rank(second)) > 2 || Math.max(rank(first), rank(second)) < 3) continue;
    first.push(...second);
    duplicates.add(second);
  }

  const fixtures: Fixture[] = [];
  const aliases = new Map<string, Fixture>();
  const members = new Map<string, Fixture[]>();
  for (const group of consolidated) {
    if (duplicates.has(group)) continue;
    const stable = [...group].sort((a, b) => a.id.localeCompare(b.id))[0];
    const authoritativeStatus = [...group].filter((match) => match.overrideAt && match.rawStatus)
      .sort((a, b) => +b.overrideAt! - +a.overrideAt!)[0];
    const schedule = authoritativeStatus && ["cancelled", "postponed"].includes(authoritativeStatus.rawStatus!)
      ? authoritativeStatus : [...group].sort((a, b) => dateRanks[b.precision] - dateRanks[a.precision]
        || (b.overrideAt?.getTime() ?? 0) - (a.overrideAt?.getTime() ?? 0)
        || Number(b.source !== "Liquipedia") - Number(a.source !== "Liquipedia") || a.id.localeCompare(b.id))[0];
    const result = [...group].sort((a, b) => Number(b.settled) - Number(a.settled)
      || Number(b.winner !== null || b.drawn) - Number(a.winner !== null || a.drawn) || b.gameCount - a.gameCount)[0];
    const anchor = stable.opponentOrder.every(Boolean) ? stable : result.opponentOrder.every(Boolean) ? result : schedule;
    const reversed = Boolean(anchor.opponentOrder[0]) && anchor.opponentOrder[0] === result.opponentOrder[1]
      && anchor.opponentOrder[1] === result.opponentOrder[0];
    const resultOpponents = reversed ? [result.opponents[1], result.opponents[0]] as const : result.opponents;
    const opponents = anchor.opponents.map((team, index) => team.key === resultOpponents[index].key
      ? { ...team, score: resultOpponents[index].score } : team) as unknown as Fixture["opponents"];
    const fixture: Fixture = {
      ...stable, opponents, opponentOrder: anchor.opponentOrder,
      date: schedule.date, day: schedule.day, precision: schedule.precision, source: schedule.source,
      rawStatus: authoritativeStatus?.rawStatus ?? schedule.rawStatus ?? (result.rawStatus === "live" ? null : result.rawStatus),
      settled: result.settled, walkover: result.walkover,
      drawn: result.drawn, winner: reversed && result.winner !== null ? (result.winner === 0 ? 1 : 0) : result.winner,
      endedAt: result.endedAt, bestOf: result.bestOf ?? schedule.bestOf, gameCount: result.gameCount,
      dataId: result.id, roster: reversed ? [result.roster[1], result.roster[0]] : result.roster,
      patch: result.patch ?? schedule.patch, bracket: result.bracket ?? schedule.bracket,
    };
    fixtures.push(fixture);
    members.set(fixture.id, group);
    for (const match of group) aliases.set(match.id, fixture);
  }
  return { fixtures, aliases, members };
}

export function orientFor(fixture: Fixture, original: Fixture): Fixture {
  const current = original.opponentOrder;
  if (fixture.opponentOrder[0] && current[0] === fixture.opponentOrder[1] && current[1] === fixture.opponentOrder[0]) {
    return { ...fixture, id: original.id, opponents: [fixture.opponents[1], fixture.opponents[0]], opponentOrder: current,
      roster: [fixture.roster[1], fixture.roster[0]],
      winner: fixture.winner === null ? null : fixture.winner === 0 ? 1 : 0 };
  }
  return { ...fixture, id: original.id };
}
