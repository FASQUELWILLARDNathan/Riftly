export type Slot = 0 | 1;
export type Advancement = "winner" | "loser" | "reset";

type Source = { id: string; slot: Slot | null };

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function string(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function index(value: unknown) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function bracketData(value: unknown, id: string | null, matchId: string | null, page: string | null) {
  const data = object(value);
  if (!id || data.type !== "bracket") return null;

  const reference = (value: unknown) => {
    const ref = string(value);
    return ref && /^R(?:\d+-M\d+|xM(?:TP|BR))$/i.test(ref) ? `${id}_${ref}` : ref;
  };
  const coordinates = object(data.coordinates);
  const lowerIds = Array.isArray(data.lowerMatchIds) ? data.lowerMatchIds : [];
  const legacy = [reference(data.toupper), reference(data.tolower)];
  const sources: Source[] = [];
  // LPDB stores zero-based indices. "Lower" means upstream in the tree, irrespective of bracket section.
  for (const entry of Array.isArray(data.loweredges) ? data.loweredges : []) {
    const edge = object(entry);
    const slot = index(edge.opponentIndex);
    const from = reference(lowerIds[index(edge.lowerMatchIndex) ?? -1]);
    if (from && (slot === 0 || slot === 1)) sources.push({ id: from, slot });
  }
  for (const value of lowerIds) {
    const from = reference(value);
    if (from && !sources.some((source) => source.id === from)) sources.push({ id: from, slot: null });
  }
  if (!lowerIds.length) {
    legacy.forEach((from, slot) => {
      if (from) sources.push({ id: from, slot: legacy[0] && legacy[1] ? slot as Slot : null });
    });
  }

  const advances = Array.isArray(data.advancespots) ? data.advancespots : null;
  return {
    id, matchId, page,
    header: string(data.header) ?? string(data.inheritedheader),
    sectionHeader: string(data.sectionheader),
    section: string(data.bracketsection),
    sectionIndex: index(coordinates.sectionIndex),
    round: index(coordinates.roundIndex),
    semanticRound: index(coordinates.semanticRoundIndex),
    order: index(coordinates.matchIndexInRound),
    sources,
    winnerTo: reference(data.winnerto) ?? reference(object(advances?.[0]).matchId) ?? reference(data.upperMatchId),
    loserTo: reference(data.loserto) ?? reference(object(advances?.[1]).matchId),
    thirdPlace: reference(data.thirdplace),
    reset: reference(data.bracketreset),
    qualifies: data.qualwin === true || data.qualwin === "true" || object(advances?.[0]).type === "qualify",
  };
}
