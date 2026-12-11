import { matchSummary } from "./calendar.service";
import { leagueLabel, textKey } from "./competitions";
import type { Advancement, Slot } from "./bracket-data";
import type { Fixture } from "./match-data";
import verifiedLinks from "./bracket-links.json";

type Lane = "upper" | "lower" | "single" | "final";
type Placement = "final" | "reset" | "third";
type Edge = { from: string; to: string; outcome: Advancement; slot: Slot | null };
type RelatedMatch = { id: string; label: string };
type RelatedEdge = { from: RelatedMatch; to: RelatedMatch; outcome: "winner" | "loser" };
type Supplement = { page: string; source: string; losers: Record<string, string> };
const supplements: Record<string, Supplement> = verifiedLinks;

const headers: Record<string, string> = {
  r1: "Grande finale", r2: "Demi-finales", r3: "Quarts de finale",
  u1: "Grande finale", u2: "Finale du tableau supérieur",
  u3: "Demi-finales du tableau supérieur", u4: "Quarts du tableau supérieur",
  l2: "Finale du tableau inférieur", l3: "Demi-finales du tableau inférieur", l4: "Quarts du tableau inférieur",
  m1: "Finale du tableau intermédiaire", m2: "Demi-finales du tableau intermédiaire", m3: "Quarts du tableau intermédiaire",
  tp: "Match pour la troisième place", q: "Qualification",
};

function roundInfo(match: Fixture, placement: Placement | null, hasLower: boolean) {
  const data = match.bracket;
  const header = data?.header ?? "";
  const [, code, round] = header.match(/^[!$]([a-z0-9]+)(?:[!$](\d+|x))?$/i) ?? [];
  const lower = data?.section === "lower" || /^l[2-4x]$/.test(code ?? "");
  const upper = /^u[2-4x]$/.test(code ?? "") || (data?.section === "upper" && hasLower && !/^r/.test(code ?? ""));
  const lane: Lane = placement ? "final" : lower ? "lower" : upper ? "upper" : "single";
  const roundNumber = round && round !== "x" ? Number(round) : (data?.semanticRound ?? data?.round ?? -1) + 1;
  const generic = roundNumber ? `Tour ${roundNumber}` : "Matchs";
  const roundNames: Record<string, string> = {
    ux: `${generic} du tableau supérieur`, lx: `${generic} du tableau inférieur`, mx: `${generic} du tableau intermédiaire`,
  };
  const literal = !/^[!$]/.test(header) ? header.split(",")[0].trim() : "";
  const label = placement === "reset" ? "Seconde finale"
    : placement === "third" ? headers.tp
    : literal || headers[code] || roundNames[code] || (placement === "final" ? headers.u1 : generic);
  return { lane, label, placement, round: data?.round ?? null, order: data?.order ?? null };
}

function uniqueMatches(matches: Fixture[]) {
  const bySource = new Map<string, Fixture | null>();
  for (const match of matches) {
    const ref = match.bracket?.matchId ?? match.sourceId;
    if (ref) bySource.set(ref, bySource.has(ref) ? null : match);
  }
  return bySource;
}

function tournamentId(match: Fixture) {
  return JSON.stringify([match.league, match.season, match.split, textKey(match.tournament ?? "")]);
}

function buildBracket(id: string, matches: Fixture[], now: Date, related: RelatedEdge[]) {
  const first = matches[0];
  const refs = uniqueMatches(matches);
  const edges: Edge[] = [];
  const sources = new Set<string>();
  const placements = new Map<string, Placement>();
  const outgoing = new Map<string, Edge[]>();
  let incomplete = matches.some((match) => !match.bracket);

  function resolve(ref: string) {
    const match = refs.get(ref);
    if (!match) incomplete = true;
    return match;
  }

  function reaches(from: string, to: string) {
    const visited = new Set([from]);
    for (const id of visited) {
      if (id === to) return true;
      for (const edge of outgoing.get(id) ?? []) visited.add(edge.to);
    }
    return false;
  }

  function add(from: Fixture, to: Fixture, outcome: Advancement, slot: Slot | null = null) {
    const next = outgoing.get(from.id) ?? [];
    if (next.some((edge) => edge.to === to.id && edge.outcome === outcome)) return;
    if (reaches(to.id, from.id)) { incomplete = true; return; }

    const edge = { from: from.id, to: to.id, outcome, slot };
    edges.push(edge);
    next.push(edge);
    outgoing.set(from.id, next);
  }

  for (const target of matches) {
    const data = target.bracket;
    if (!data) continue;
    for (const source of data.sources) {
      const from = resolve(source.id);
      if (from) add(from, target, from.bracket?.loserTo === data.matchId ? "loser" : "winner", source.slot);
    }
    for (const [ref, placement] of [[data.reset, "reset"], [data.thirdPlace, "third"]] as const) {
      if (!ref) continue;
      const other = resolve(ref);
      if (other) placements.set(other.id, placement);
    }
  }

  for (const match of matches) {
    const data = match.bracket;
    if (!data) continue;
    const supplement = supplements[data.id];
    const shortId = data.matchId?.startsWith(`${data.id}_`) ? data.matchId.slice(data.id.length + 1) : null;
    const verifiedLoser = data.page === supplement?.page && shortId ? supplement.losers[shortId] : null;
    const loserTo = data.loserTo ?? (verifiedLoser ? `${data.id}_${verifiedLoser}` : null);
    for (const [ref, outcome] of [[data.winnerTo, "winner"], [loserTo, "loser"], [data.reset, "reset"]] as const) {
      if (!ref) continue;
      const local = refs.get(ref);
      const external = related.some((edge) => edge.from.id === match.id && edge.outcome === outcome);
      const to = external && !local ? null : resolve(ref);
      if (to) {
        add(match, to, outcome);
        if (outcome === "loser" && !data.loserTo && verifiedLoser) sources.add(supplement.source);
      }
    }
    const third = data.thirdPlace && refs.get(data.thirdPlace);
    if (third) {
      for (const edge of edges.filter((edge) => edge.to === match.id && edge.outcome === "winner")) {
        const semifinal = matches.find((entry) => entry.id === edge.from)!;
        if (!semifinal.bracket?.loserTo) add(semifinal, third, "loser");
      }
    }
  }

  // The result may use a different opponent order than the template. Orient ports only on already verified edges.
  const byId = new Map(matches.map((match) => [match.id, match]));
  const established = new Map<Edge, { team: string; actual: Slot | null }>();
  const orientation = new Map<string, Set<boolean>>();
  for (const edge of edges) {
    const from = byId.get(edge.from)!;
    if (!from.settled || from.winner === null || edge.outcome === "reset") continue;
    const team = from.opponents[edge.outcome === "winner" ? from.winner : 1 - from.winner].key;
    if (!team) continue;
    const opponents = byId.get(edge.to)!.opponents;
    const matching = opponents.flatMap((opponent, slot) => opponent.key === team ? [slot as Slot] : []);
    const actual = matching.length === 1 ? matching[0] : null;
    established.set(edge, { team, actual });
    if (actual === null || edge.slot === null) continue;
    const flips = orientation.get(edge.to) ?? new Set<boolean>();
    flips.add(edge.slot !== actual);
    orientation.set(edge.to, flips);
  }

  const byPort = new Map<string, Edge[]>();
  for (const edge of edges) {
    const team = established.get(edge);
    const flips = orientation.get(edge.to);
    if (edge.slot !== null && flips?.size === 1 && flips.has(true)) edge.slot = edge.slot === 0 ? 1 : 0;
    if (team?.actual != null) edge.slot = team.actual;
    if (edge.slot === null) continue;
    const target = byId.get(edge.to)!;
    if (team && target.opponents[edge.slot].key && target.opponents[edge.slot].key !== team.team) {
      edge.slot = null;
      incomplete = true;
      continue;
    }
    const key = `${edge.to}:${edge.slot}`;
    const entries = byPort.get(key) ?? [];
    entries.push(edge);
    byPort.set(key, entries);
  }
  for (const entries of byPort.values()) {
    if (entries.length < 2) continue;
    incomplete = true;
    for (const edge of entries) edge.slot = null;
  }

  for (const match of matches) {
    const header = match.bracket?.header ?? "";
    if (placements.has(match.id)) continue;
    if (/^[!$]tp\b|\bthird[ -]place\b|^3rd place/i.test(header)) placements.set(match.id, "third");
    else if (/\bbracket reset\b/i.test(header)) placements.set(match.id, "reset");
    else if (!match.bracket?.qualifies && !match.bracket?.winnerTo
      && !outgoing.get(match.id)?.some((edge) => edge.outcome === "winner")
      && (/^[!$][ur]1(?:[!$]|$)|^(?:grand )?finals?\b/i.test(header) || match.bracket?.reset)) {
      placements.set(match.id, "final");
    }
  }

  const hasLower = matches.some((match) => match.bracket?.section === "lower");
  const nodes = matches.map((match) => ({
    ...matchSummary(match, now),
    ...roundInfo(match, placements.get(match.id) ?? null, hasLower),
    byeSlots: match.opponents.flatMap((opponent, slot) => opponent.bye ? [slot] : []),
  })).sort((a, b) => (a.round ?? Infinity) - (b.round ?? Infinity)
    || (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id));
  const finals = nodes.filter((match) => match.placement === "final");
  const final = finals.length === 1 ? finals[0] : null;
  const reset = final && matches.find((match) => match.id === final.id)?.bracket?.reset;
  const decidingMatch = reset ? nodes.find((match) => match.id === refs.get(reset)?.id) : final;
  const completed = decidingMatch?.state === "cancelled" && reset ? final : decidingMatch;
  const champion = first.phase === "playoffs" && completed?.state === "finished" && completed.winner
    ? completed.opponents[Number(completed.winner) - 1] : null;

  const connected = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  if (nodes.length > 1 && nodes.some((node) => !connected.has(node.id))) incomplete = true;
  if (hasLower && nodes.some((node) => node.lane === "upper" && !outgoing.get(node.id)?.some((edge) => edge.outcome === "loser"))) incomplete = true;

  const event = first.tournament ?? [leagueLabel(first.league), first.season, first.splitLabel].filter(Boolean).join(" ");
  const sectionName = matches.find((match) => match.bracket?.sectionHeader)?.bracket?.sectionHeader;
  const section = sectionName ?? first.phaseLabel ?? first.section;
  const label = section && !textKey(event).includes(textKey(section)) ? `${event} — ${section}` : event;
  const coverage = !edges.length && (nodes.length > 1 || incomplete) ? "list" : incomplete ? "partial" : "graph";
  if (coverage === "list") {
    nodes.sort((a, b) => (a.round ?? Infinity) - (b.round ?? Infinity)
      || (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) || a.id.localeCompare(b.id));
  }
  return {
    id, sourceId: first.bracket?.id ?? null, tournamentId: tournamentId(first),
    league: first.league, season: first.season, split: first.split, phase: first.phase,
    tournament: event, label, champion: champion?.key ? champion : null,
    coverage, matches: nodes, edges, related, references: [...sources],
  };
}

export function bracketsFor(matches: Fixture[], now: Date) {
  const groups = new Map<string, Fixture[]>();
  const groupOf = new Map<string, string>();
  // Some playoffs are exported as match lists. Keep them visible when no bracket metadata is published.
  for (const match of matches) {
    if (!match.bracket && match.phase !== "playoffs" && match.phase !== "play-in") continue;
    const key = JSON.stringify([tournamentId(match), match.phase, match.bracket?.id ?? match.page, Boolean(match.bracket)]);
    const group = groups.get(key) ?? [];
    group.push(match);
    groups.set(key, group);
    groupOf.set(match.id, key);
  }
  const known = uniqueMatches(matches.filter((match) => groupOf.has(match.id)));
  const related = new Map<string, RelatedEdge[]>();
  const describe = (match: Fixture) => ({ id: match.id, label: match.opponents.map((team) => team.name).join(" – ") });
  for (const match of matches) {
    const bracket = match.bracket;
    if (!bracket) continue;
    for (const [ref, outcome] of [[bracket.winnerTo, "winner"], [bracket.loserTo, "loser"]] as const) {
      const target = ref && known.get(ref);
      if (!target || tournamentId(target) !== tournamentId(match)) continue;
      const from = groupOf.get(match.id)!;
      const to = groupOf.get(target.id)!;
      if (from === to) continue;
      const edge = { from: describe(match), to: describe(target), outcome };
      for (const id of [from, to]) {
        const entries = related.get(id) ?? [];
        entries.push(edge);
        related.set(id, entries);
      }
    }
  }
  return [...groups].map(([id, group]) => buildBracket(id, group, now, related.get(id) ?? []));
}
