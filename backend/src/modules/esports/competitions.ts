export const leagues = [
  { code: "lec", label: "LEC", name: "League of Legends EMEA Championship", location: "EMEA", kind: "regional" },
  { code: "lpl", label: "LPL", name: "League of Legends Pro League", location: "Chine", kind: "regional" },
  { code: "lck", label: "LCK", name: "League of Legends Champions Korea", location: "Corée du Sud", kind: "regional" },
  { code: "lcs", label: "LCS", name: "League Championship Series", location: "Amérique du Nord", kind: "regional" },
  { code: "cblol", label: "CBLOL", name: "Campeonato Brasileiro de League of Legends", location: "Brésil", kind: "regional" },
  { code: "lcp", label: "LCP", name: "League of Legends Championship Pacific", location: "Asie-Pacifique", kind: "regional" },
  { code: "worlds", label: "Worlds", name: "Championnat du monde", location: "International", kind: "international" },
  { code: "msi", label: "MSI", name: "Mid-Season Invitational", location: "International", kind: "international" },
  { code: "first-stand", label: "First Stand", name: "First Stand Tournament", location: "International", kind: "international" },
] as const;

export type LeagueCode = typeof leagues[number]["code"];

const otherCompetitions: Record<string, string> = {
  lfl: "LFL", lta: "LTA", ewc: "EWC", pcs: "PCS", vcs: "VCS",
  emea: "EMEA Masters", "red-bull": "Red Bull League of Its Own", other: "Autre",
};

export function textKey(value: string) {
  return value.normalize("NFKC").replace(/_/g, " ").trim().replace(/\s+/g, " ").toLowerCase();
}

export const phases: Record<string, string> = {
  regular: "Saison régulière", groups: "Groupes", swiss: "Ronde suisse",
  "play-in": "Play-in", playoffs: "Playoffs", qualifiers: "Qualifications",
  exhibition: "Exhibition",
};

const splits: [string, string, RegExp][] = [
  ["lock-in", "Lock-In", /\block[ -]?in\b/],
  ["versus", "Versus", /\bversus\b/],
  ["cup", "Cup", /\bcup\b/],
  ["split-1", "Split 1", /\bsplit[ /-]*1\b/],
  ["split-2", "Split 2", /\bsplit[ /-]*2\b/],
  ["split-3", "Split 3", /\bsplit[ /-]*3\b/],
  ["winter", "Winter", /\bwinter\b/],
  ["spring", "Spring", /\bspring\b/],
  ["summer", "Summer", /\bsummer\b/],
  ["kickoff", "Season Kickoff", /\bkick[ -]?off\b/],
  ["mid-season", "Mid Season", /\bmid[ -]season\b/],
  ["season-finals", "Season Finals", /\bseason finals\b/],
  ["regional-finals", "Regional Finals", /\bregional finals\b/],
  ["opening", "Opening", /\bopening\b/],
  ["closing", "Closing", /\bclosing\b/],
  ["promotion", "Promotion", /\b(promotion|expansion)\b/],
  ["season", "Saison", /\bseason\b/],
];

export function canonicalLeague(series: string | null, tournament: string | null, season: number | null): LeagueCode | string {
  const source = textKey(series ?? "");
  const event = textKey(tournament ?? "");
  if (/red bull league of its own/.test(source || event)) return "red-bull";
  if (/world championships?|^(?:20\d{2} )?worlds\b|\bworld championship\b/.test(source + " " + event)) return "worlds";
  if (/mid[ -]season invitational|^msi\b/.test(source || event)) return "msi";
  if (/first stand/.test(source || event)) return "first-stand";
  if (/^lta\b|^lol championship of the americas$/.test(source || event)) {
    if (season === 2025 && /^lta north\b/.test(event)) return "lcs";
    if (season === 2025 && /^lta south\b/.test(event)) return "cblol";
    if (/^lta north\b.*\bpromotion\b/.test(event)) return "lcs";
    if (/^lta south\b.*\bpromotion\b/.test(event)) return "cblol";
    return "lta";
  }
  if (source === "lec" || /^(lec|eu lcs)\b/.test(event) || /^league of legends (emea|european) championship/.test(source)) return "lec";
  if (/^(lpl|lol pro league|league of legends pro league)$/.test(source) || (!source && /^lpl\b/.test(event))) return "lpl";
  if (/^(lck|lol champions korea|league of legends champions korea)$/.test(source) || (!source && /^lck\b/.test(event))) return "lck";
  if (/^(lcs|na lcs|league championship series)$/.test(source) || (!source && /^(na )?lcs\b/.test(event))) return "lcs";
  if (/^(cblol|campeonato brasileiro de league of legends)$/.test(source) || (!source && /^cblol\b/.test(event))) return "cblol";
  if (/^(lcp|lol championship pacific|league of legends championship pacific)$/.test(source) || (!source && /^lcp\b/.test(event))) return "lcp";
  if (source === "lfl") return "lfl";
  if (source === "pcs") return "pcs";
  if (source === "vcs" || source === "vietnam championship series") return "vcs";
  if (source === "emea masters" || source === "european masters") return "emea";
  if (source === "esports world cup") return "ewc";
  return "other";
}

export function leagueLabel(code: string) {
  return leagues.find((league) => league.code === code)?.label ?? otherCompetitions[code] ?? code.toUpperCase();
}

export function competitionOf(row: {
  pagename: string | null; tournament: string | null; series: string | null;
  section: string | null; date: Date | null; bracketType: string | null;
}) {
  const tournament = textKey(row.tournament ?? "");
  const path = textKey(row.pagename ?? "");
  const section = textKey(row.section ?? "");
  const season = Number(tournament.match(/\b(20\d{2})\b/)?.[1] ?? path.match(/\b(20\d{2})\b/)?.[1]) || row.date?.getUTCFullYear() || null;
  const league = canonicalLeague(row.series, row.tournament, season);
  const split = splits.find(([, , pattern]) => pattern.test(tournament))
    ?? splits.find(([, , pattern]) => pattern.test(path));
  const scope = [path, tournament, section].join(" ");
  let phase: string | null = null;
  if (league === "red-bull" || /\bshowmatch\b/.test(scope)) phase = "exhibition";
  else if (/\b(qualifiers?|qualification|promotion|expansion)\b/.test(scope)) phase = "qualifiers";
  else if (/\bplay[ -]?ins?\b/.test(scope)) phase = "play-in";
  else if (/\bswiss\b/.test(scope)) phase = "swiss";
  else if (/\b(playoffs?|knockouts?|elimination)\b/.test(scope) || row.bracketType === "bracket") phase = "playoffs";
  else if (/\b(group|groups|rumble)\b/.test(scope)) phase = "groups";
  else if (/\b(weeks?|regular|round robin|rounds?)\b/.test(scope) || row.bracketType === "matchlist") phase = "regular";
  return { league, season, split: split?.[0] ?? null, splitLabel: split?.[1] ?? null, phase, phaseLabel: phase ? phases[phase] : null };
}
