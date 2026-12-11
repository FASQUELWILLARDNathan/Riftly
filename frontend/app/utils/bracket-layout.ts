import type { BracketEdge, BracketLane, BracketMatch } from "../api/esports";

export const bracketCard = { width: 214, height: 92, ports: [45, 75] } as const;
const matchPort = 60;
const columnGap = 60;
const rowGap = 28;
const padding = 22;
const laneHeader = 69;
const laneGap = 18;

type PositionedMatch = { id: string; x: number; y: number; column: number };
type MatchNode = Pick<BracketMatch, "id" | "lane" | "round" | "order" | "label" | "placement">;
type Heading = { column: number; x: number; y: number; labels: string[] };
type Band = { lane: BracketLane; y: number; height: number };

function columnsFor(matches: MatchNode[], edges: BracketEdge[]) {
  const rounds = [...new Set(matches.flatMap((match) => match.round === null ? [] : [match.round]))].sort((a, b) => a - b);
  const rank = new Map(rounds.map((round, column) => [round, column]));
  const matchById = new Map(matches.map((match) => [match.id, match]));
  const roundKey = (match: MatchNode) => JSON.stringify([match.lane, match.round ?? match.label, match.placement]);
  // Align matches in each source round. If grouping introduces a cycle, keep individual nodes instead.
  for (const key of [roundKey, (match: MatchNode) => match.id]) {
    const groups = new Map<string, number>();
    const outgoing = new Map<string, Set<string>>();
    const incoming = new Map<string, number>();
    for (const match of matches) {
      const base = match.round === null ? 0 : rank.get(match.round)!;
      groups.set(key(match), Math.max(base, groups.get(key(match)) ?? 0));
    }
    for (const edge of edges) {
      const from = matchById.get(edge.from);
      const to = matchById.get(edge.to);
      if (!from || !to) continue;
      const next = outgoing.get(key(from)) ?? new Set<string>();
      if (next.has(key(to))) continue;
      next.add(key(to));
      outgoing.set(key(from), next);
      incoming.set(key(to), (incoming.get(key(to)) ?? 0) + 1);
    }
    const queue = [...groups.keys()].filter((id) => !incoming.has(id));
    for (const id of queue) {
      for (const target of outgoing.get(id) ?? []) {
        groups.set(target, Math.max(groups.get(target)!, groups.get(id)! + 1));
        incoming.set(target, incoming.get(target)! - 1);
        if (!incoming.get(target)) queue.push(target);
      }
    }
    if (queue.length !== groups.size) continue;
    const last = Math.max(0, ...groups.values());
    const hasReset = matches.some((match) => match.placement === "reset");
    const lastFinal = Math.max(0, ...matches.filter((match) => match.placement === "final").map((match) => groups.get(key(match))!));
    const final = hasReset ? Math.max(last - 1, lastFinal) : last;
    return new Map(matches.map((match) => [match.id, match.placement === "reset" ? Math.max(last, final + 1)
      : match.placement ? Math.max(groups.get(key(match))!, final) : groups.get(key(match))!]));
  }
  return new Map(matches.map((match) => [match.id, match.round === null ? 0 : rank.get(match.round)!]));
}

function route(edge: BracketEdge, from: PositionedMatch, to: PositionedMatch, cards: PositionedMatch[], index: number) {
  if (from.column >= to.column) return null;
  const startX = from.x + bracketCard.width;
  const startY = from.y + matchPort;
  const endY = to.y + (edge.slot === null ? matchPort : bracketCard.ports[edge.slot]);
  const offset = (index % 5 - 2) * 4;
  const enter = to.x - columnGap / 2 + offset;
  if (to.column - from.column === 1) return `M${startX} ${startY} H${enter} V${endY} H${to.x}`;

  const leave = startX + columnGap / 2 + offset;
  const obstacles = cards.filter((card) => card.column > from.column && card.column < to.column);
  const clear = (y: number) => obstacles.every((card) => y < card.y - 7 || y > card.y + bracketCard.height + 7);
  const candidates = [startY, endY, ...obstacles.flatMap((card) => [card.y - 9, card.y + bracketCard.height + 9])];
  const corridor = candidates.filter(clear).sort((a, b) =>
    Math.abs(a - startY) + Math.abs(a - endY) - Math.abs(b - startY) - Math.abs(b - endY))[0];
  return `M${startX} ${startY} H${leave} V${corridor} H${enter} V${endY} H${to.x}`;
}

export function layoutBracket(matches: MatchNode[], edges: BracketEdge[]) {
  const columns = columnsFor(matches, edges);
  const positions = new Map<string, PositionedMatch>();
  const incoming = new Map<string, BracketEdge[]>();
  const headings: Heading[] = [];
  const bands: Band[] = [];
  edges.forEach((edge) => {
    const group = incoming.get(edge.to) ?? [];
    group.push(edge);
    incoming.set(edge.to, group);
  });
  const last = Math.max(0, ...columns.values());
  const lanes: BracketLane[] = ["single", "upper", "lower", "final"];
  const x = (column: number) => padding + column * (bracketCard.width + columnGap);
  let bandTop = padding;

  for (const lane of lanes) {
    const groups = new Map<number, MatchNode[]>();
    for (const match of matches) {
      if (match.lane !== lane) continue;
      const column = columns.get(match.id)!;
      const group = groups.get(column) ?? [];
      group.push(match);
      groups.set(column, group);
    }
    if (!groups.size) continue;
    const start = lane === "final" ? padding + laneHeader : bandTop + laneHeader;
    let bottom = start;
    for (const [column, group] of [...groups].sort(([a], [b]) => a - b)) {
      group.sort((a, b) => Number(a.placement === "third") - Number(b.placement === "third")
        || (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id));
      let nextY = start;
      for (const [index, match] of group.entries()) {
        const parents = (incoming.get(match.id) ?? []).flatMap((edge) => {
          const parent = positions.get(edge.from);
          return parent && (lane === "final" || parent.y >= start) ? [parent.y] : [];
        });
        const ideal = parents.length ? parents.reduce((sum, y) => sum + y, 0) / parents.length
          : start + index * (bracketCard.height + rowGap);
        const y = Math.max(nextY, Math.round(ideal));
        positions.set(match.id, { id: match.id, x: x(column), y, column });
        bottom = Math.max(bottom, y + bracketCard.height);
        nextY = y + bracketCard.height + (lane === "final" ? 43 : rowGap);
        if (lane === "final") headings.push({ column, x: x(column), y: y - 28, labels: [match.label] });
      }
      if (lane !== "final") headings.push({
        column, x: x(column), y: bandTop + 29, labels: [...new Set(group.map((match) => match.label))],
      });
    }
    if (lane !== "final") bands.push({ lane, y: bandTop, height: bottom + padding - bandTop });
    bandTop = Math.max(bandTop, bottom + padding + laneGap);
  }

  const cards = [...positions.values()];
  const paths = edges.flatMap((edge, index) => {
    const from = positions.get(edge.from);
    const to = positions.get(edge.to);
    const d = from && to ? route(edge, from, to, cards, index) : null;
    return d ? [{ ...edge, d }] : [];
  });
  return {
    width: x(last) + bracketCard.width + padding,
    height: bandTop - laneGap,
    headings, bands, positions, paths,
  };
}
