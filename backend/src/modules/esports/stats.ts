import { dayOf, nonNegative, record, type Fixture } from "./match-data";
import type { Game, GamePlayer, GameSide } from "./games";

export type Metric = { value: number | null; n: number; denominator?: number };
type Unit = "number" | "percent" | "seconds";
type Definition = { id: string; label: string; unit: Unit; formula: string };
type Selection<T> = (observation: T) => number | null;
type Measure<T> = Definition & { compute: (sample: T) => Metric };

export type Result = "win" | "loss" | "draw";
type Series = { result: Result; match: Fixture; score: number | null; opposingScore: number | null };
export type TeamGame = { match: Fixture; game: Game; side: GameSide; opposite: GameSide; won: boolean };
export type PlayerGame = TeamGame & { player: GamePlayer; teamKey: string; teamName: string };
export type TeamSample = { games: TeamGame[]; series: Series[]; rating?: { value: number; n: number } };

const missing: Metric = { value: null, n: 0 };
const mean = <T>(items: T[], select: Selection<T>) => {
  const metric = total(items, select);
  return metric.value === null ? metric : { value: metric.value / metric.n, n: metric.n };
};

function total<T>(items: T[], select: Selection<T>): Metric {
  let value = 0;
  let n = 0;
  for (const item of items) {
    const observed = select(item);
    if (observed === null || !Number.isFinite(observed)) continue;
    value += observed;
    n++;
  }
  return n ? { value, n } : missing;
}

function ratio<T>(items: T[], numerator: Selection<T>, denominator: Selection<T>, factor = 100): Metric {
  let sum = 0;
  let base = 0;
  let n = 0;
  for (const item of items) {
    const num = numerator(item);
    const den = denominator(item);
    if (num === null || den === null || den <= 0) continue;
    sum += num;
    base += den;
    n++;
  }
  return n ? { value: sum / base * factor, n, denominator: base } : missing;
}

function metric<T>(id: string, label: string, unit: Unit, formula: string, compute: Measure<T>["compute"]): Measure<T> {
  return { id, label, unit, formula, compute };
}

function results<T>(items: T[], won: (item: T) => boolean, target: boolean): Metric {
  return total(items, (item) => Number(won(item) === target));
}

const matchMinutes = (item: TeamGame) => item.game.duration === null ? null : item.game.duration / 60;
const win = (item: TeamGame) => Number(item.won);
const seriesWin = (item: Series) => item.result === "win";
const seriesRate = (items: Series[]) => ratio(items, (item) => Number(seriesWin(item)), () => 1);
const rate = (items: TeamGame[]) => ratio(items, win, () => 1);
const added = (a: number | null, b: number | null) => a !== null && b !== null ? a + b : null;
const difference = (a: number | null, b: number | null) => a !== null && b !== null ? a - b : null;

function distinct(counted: string[][]): Metric {
  const covered = counted.filter((values) => values.length);
  return covered.length ? { value: new Set(covered.flat()).size, n: covered.length } : missing;
}

function kda<T>(games: T[], select: (game: T) => Pick<GamePlayer, "kills" | "deaths" | "assists">): Metric {
  const covered = games.map(select).filter((player) => player.kills !== null && player.deaths !== null && player.assists !== null);
  const killsAssists = total(covered, (player) => added(player.kills, player.assists));
  const deaths = total(covered, (player) => player.deaths);
  return killsAssists.value === null || deaths.value === null ? missing
    : { value: killsAssists.value / Math.max(1, deaths.value), n: covered.length };
}

function timeStat(timeline: Record<string, unknown>, minute: number, attribute: "gold" | "cs" | "xp") {
  return nonNegative(record(timeline[minute])[attribute]);
}

const playerAverage = (id: string, label: string, key: keyof Pick<GamePlayer, "kills" | "deaths" | "assists" | "cs" | "gold" | "damage">) =>
  metric<PlayerGame[]>(id, label, "number", "Moyenne des valeurs renseignées par partie.",
    (games) => mean(games, (game) => game.player[key]));
const playerRate = (id: string, label: string, key: "cs" | "gold" | "damage" | "vision") =>
  metric<PlayerGame[]>(id, label, "number", "Total sur les parties couvertes divisé par leur durée cumulée, en minutes.",
    (games) => ratio(games, (game) => game.player[key], matchMinutes, 1));
const playerShare = (id: string, label: string, key: "kills" | "gold" | "damage") =>
  metric<PlayerGame[]>(id, label, "percent", "Total du joueur divisé par le total de son équipe sur les mêmes parties.",
    (games) => ratio(games, (game) => game.player[key], (game) => game.side[key]));
const playerTotal = (id: string, label: string, key: "kills" | "deaths" | "assists" | "wardsPlaced" | "wardsKilled" | "soloKills" | "soloDeaths" | "firstBlood") =>
  metric<PlayerGame[]>(id, label, "number", "Somme sur les parties où la métrique est renseignée.",
    (games) => total(games, (game) => game.player[key]));
const playerDelta = (minute: number, key: "gold" | "cs" | "xp", label: string) =>
  metric<PlayerGame[]>(`${key}Diff${minute}`, `Δ ${label} à ${minute} min`, "number",
    "Écart moyen face au joueur de même rôle, sur les parties où les deux valeurs sont renseignées.",
    (games) => mean(games, (game) => {
      if (!game.player.role) return null;
      const opponent = game.opposite.players.find((player) => player.role === game.player.role);
      return opponent ? difference(timeStat(game.player.timeline, minute, key), timeStat(opponent.timeline, minute, key)) : null;
    }));

const playerCombatMetrics = [
  metric<PlayerGame[]>("kda", "KDA", "number", "(Kills + assists) ÷ max(1, morts), sur les parties avec les trois valeurs.", (games) => kda(games, (game) => game.player)),
  playerAverage("kpg", "Kills par partie", "kills"),
  playerAverage("dpg", "Morts par partie", "deaths"),
  playerAverage("apg", "Assists par partie", "assists"),
];

export const playerMetrics = [
  metric<PlayerGame[]>("games", "Parties", "number", "Parties terminées avec participation identifiée.", (games) => total(games, () => 1)),
  metric<PlayerGame[]>("wins", "Victoires", "number", "Parties gagnées parmi les participations identifiées.", (games) => results(games, (game) => game.won, true)),
  metric<PlayerGame[]>("losses", "Défaites", "number", "Parties perdues parmi les participations identifiées.", (games) => results(games, (game) => game.won, false)),
  metric<PlayerGame[]>("winRate", "Victoire %", "percent", "Parties gagnées divisées par les parties couvertes.", rate),
  playerTotal("kills", "Kills", "kills"),
  playerTotal("deaths", "Morts", "deaths"),
  playerTotal("assists", "Assists", "assists"),
  ...playerCombatMetrics,
  metric<PlayerGame[]>("kp", "Participation aux kills", "percent", "(Kills + assists) ÷ kills de l’équipe, sur les parties avec au moins un kill d’équipe.",
    (games) => ratio(games, (game) => added(game.player.kills, game.player.assists), (game) => game.side.kills)),
  playerShare("killShare", "Part des kills", "kills"),
  playerRate("csMin", "CS/min", "cs"),
  playerRate("goldMin", "Or/min", "gold"),
  playerRate("damageMin", "Dégâts/min", "damage"),
  playerShare("goldShare", "Part de l’or", "gold"),
  playerShare("damageShare", "Part des dégâts", "damage"),
  playerAverage("csGame", "CS par partie", "cs"),
  playerAverage("goldGame", "Or par partie", "gold"),
  playerAverage("damageGame", "Dégâts par partie", "damage"),
  metric<PlayerGame[]>("champions", "Champions", "number", "Champions distincts sur les parties avec un choix renseigné.", (games) => distinct(games.map((game) => game.player.champion ? [game.player.champion] : []))),
  metric<PlayerGame[]>("blue", "Victoire côté bleu", "percent", "Victoires côté bleu divisées par les parties couvertes côté bleu.", (games) => rate(games.filter((game) => game.side.side === "blue"))),
  metric<PlayerGame[]>("red", "Victoire côté rouge", "percent", "Victoires côté rouge divisées par les parties couvertes côté rouge.", (games) => rate(games.filter((game) => game.side.side === "red"))),
  metric<PlayerGame[]>("duration", "Durée moyenne", "seconds", "Durée cumulée en secondes divisée par les parties chronométrées.", (games) => mean(games, (game) => game.game.duration)),
  playerRate("visionMin", "Vision/min", "vision"),
  playerTotal("wardsPlaced", "Balises posées", "wardsPlaced"),
  playerTotal("wardsKilled", "Balises détruites", "wardsKilled"),
  ...[10, 15].flatMap((minute) => [playerDelta(minute, "gold", "or"), playerDelta(minute, "cs", "CS"), playerDelta(minute, "xp", "XP")]),
  playerTotal("soloKills", "Solo kills", "soloKills"),
  playerTotal("soloDeaths", "Solo deaths", "soloDeaths"),
  playerTotal("firstBlood", "Premiers sangs", "firstBlood"),
];

const teamAverage = (id: string, label: string, key: keyof Pick<GameSide, "kills" | "deaths" | "assists" | "towers" | "inhibitors" | "dragons" | "heralds" | "barons" | "grubs">) =>
  metric<TeamSample>(id, label, "number", "Total de l’équipe divisé par le nombre de parties couvertes.", ({ games }) => mean(games, (item) => item.side[key]));
const teamPerMinute = (id: string, label: string, key: "gold" | "cs" | "damage" | "vision") =>
  metric<TeamSample>(id, label, "number", "Total sur les parties couvertes divisé par leur durée cumulée, en minutes.",
    ({ games }) => ratio(games, (item) => item.side[key], matchMinutes, 1));
const objective = (id: string, label: string, key: "dragons" | "heralds" | "barons") =>
  metric<TeamSample>(id, label, "percent", "Objectifs pris divisés par les objectifs des deux équipes, sur les parties couvertes avec au moins un objectif de ce type.",
    ({ games }) => ratio(games, (item) => item.side[key], (item) => added(item.side[key], item.opposite[key])));
const firstObjective = (id: string, label: string, key: "firstBlood" | "firstTower" | "firstDragon") =>
  metric<TeamSample>(id, label, "percent", "Part des parties avec ce premier objectif parmi les parties où son attribution est renseignée.",
    ({ games }) => ratio(games, (item) => item.side[key] ?? (item.opposite[key] === 1 ? 0 : null), () => 1));

function coveredGames({ series, games }: TeamSample) {
  if (!series.length) return games.map((game) => ({ a: Number(game.won), b: Number(!game.won) }));
  const detailed = new Map<string, { a: number; b: number }>();
  for (const game of games) {
    const count = detailed.get(game.match.id) ?? { a: 0, b: 0 };
    if (game.won) count.a++;
    else count.b++;
    detailed.set(game.match.id, count);
  }
  return series.flatMap(({ match, score, opposingScore }) => {
    if (match.walkover) return [];
    if (score !== null && opposingScore !== null && score + opposingScore > 0) return [{ a: score, b: opposingScore }];
    const observed = detailed.get(match.id);
    return observed ? [observed] : [];
  });
}

const countedGames = (id: string, label: string, compute: Selection<{ a: number; b: number }>) =>
  metric<TeamSample>(id, label, "number", "Somme issue des scores de séries ou des parties enregistrées, hors forfaits. Le nombre d’observations indique les séries couvertes, ou les parties couvertes avec un filtre patch.",
    (sample) => total(coveredGames(sample), compute));

export const teamMetrics = [
  metric<TeamSample>("series", "Séries", "number", "Séries dont le résultat est enregistré.", ({ series }) => total(series, () => 1)),
  metric<TeamSample>("seriesWon", "Séries gagnées", "number", "Séries remportées parmi les séries avec résultat.", ({ series }) => results(series, seriesWin, true)),
  metric<TeamSample>("seriesLost", "Séries perdues", "number", "Séries perdues parmi les séries avec résultat.", ({ series }) => total(series, (item) => Number(item.result === "loss"))),
  metric<TeamSample>("seriesDrawn", "Séries nulles", "number", "Séries à égalité parmi les séries avec résultat.", ({ series }) => total(series, (item) => Number(item.result === "draw"))),
  metric<TeamSample>("seriesWinRate", "Victoire en série", "percent", "Séries gagnées divisées par toutes les séries avec résultat, matchs nuls compris.", ({ series }) => seriesRate(series)),
  countedGames("games", "Parties", (score) => score.a + score.b),
  countedGames("gamesWon", "Parties gagnées", (score) => score.a),
  countedGames("gamesLost", "Parties perdues", (score) => score.b),
  countedGames("gameDiff", "Différence de parties", (score) => score.a - score.b),
  metric<TeamSample>("winRate", "Victoire en partie", "percent", "Parties gagnées divisées par toutes les parties couvertes, hors forfaits.",
    (sample) => {
      const metric = ratio(coveredGames(sample), (score) => score.a, (score) => score.a + score.b);
      return metric.denominator ? { ...metric, n: metric.denominator } : metric;
    }),
  metric<TeamSample>("streak", "Série en cours", "number", "Victoires (+) ou défaites (−) consécutives parmi les séries datées. Un nul interrompt la série.",
    ({ series }) => {
      const dated = series.filter((item) => item.match.date);
      if (!dated.length) return missing;
      const first = dated[0].result;
      const count = dated.findIndex((item) => item.result !== first);
      return { value: (count < 0 ? dated.length : count) * (first === "draw" ? 0 : first === "win" ? 1 : -1), n: dated.length };
    }),
  ...[5, 10].map((size) => metric<TeamSample>(`form${size}`, `Forme ${size} séries`, "percent",
    `Proportion de victoires sur les ${size} dernières séries datées du périmètre.`, ({ series }) => seriesRate(series.filter((item) => item.match.date).slice(0, size)))),
  metric<TeamSample>("elo", "Elo", "number", "Cote intercompétitions construite avec les résultats datés disponibles jusqu’à la fin du périmètre. Base 1 500, K = 24.",
    ({ rating }) => rating ? { value: rating.value, n: rating.n } : missing),
  metric<TeamSample>("duration", "Durée moyenne", "seconds", "Durée cumulée en secondes divisée par le nombre de parties chronométrées.", ({ games }) => mean(games, (item) => item.game.duration)),
  teamAverage("kills", "Kills par partie", "kills"),
  teamAverage("deaths", "Morts par partie", "deaths"),
  teamAverage("assists", "Assists par partie", "assists"),
  teamPerMinute("goldMin", "Or/min", "gold"),
  teamPerMinute("damageMin", "Dégâts/min", "damage"),
  teamPerMinute("csMin", "CS/min", "cs"),
  teamAverage("towers", "Tours par partie", "towers"),
  teamAverage("inhibitors", "Inhibiteurs par partie", "inhibitors"),
  teamAverage("dragons", "Dragons par partie", "dragons"),
  teamAverage("heralds", "Hérauts par partie", "heralds"),
  teamAverage("barons", "Barons par partie", "barons"),
  teamAverage("grubs", "Larves par partie", "grubs"),
  objective("dragonControl", "Contrôle des dragons", "dragons"),
  objective("heraldControl", "Contrôle des hérauts", "heralds"),
  objective("baronControl", "Contrôle des barons", "barons"),
  metric<TeamSample>("champions", "Champions", "number", "Champions distincts sur les parties avec draft renseignée.",
    ({ games }) => distinct(games.map((item) => item.side.champions.length ? item.side.champions : item.side.players.flatMap((player) => player.champion ?? [])))),
  metric<TeamSample>("blue", "Victoire côté bleu", "percent", "Victoires côté bleu divisées par les parties couvertes côté bleu.", ({ games }) => rate(games.filter((item) => item.side.side === "blue"))),
  metric<TeamSample>("red", "Victoire côté rouge", "percent", "Victoires côté rouge divisées par les parties couvertes côté rouge.", ({ games }) => rate(games.filter((item) => item.side.side === "red"))),
  ...[1, 3, 5].map((format) => metric<TeamSample>(`bo${format}`, `Victoire BO${format}`, "percent",
    `Séries BO${format} gagnées divisées par les séries BO${format} avec résultat.`, ({ series }) => seriesRate(series.filter((item) => item.match.bestOf === format)))),
  metric<TeamSample>("gold15", "Or à 15 min", "number", "Or moyen à 15 minutes sur les parties qui fournissent ce relevé.",
    ({ games }) => mean(games, (item) => timeStat(item.side.timeline, 15, "gold"))),
  ...(["gold", "cs", "xp"] as const).map((key) => metric<TeamSample>(`${key}Diff15`, `Δ ${{ gold: "or", cs: "CS", xp: "XP" }[key]} à 15 min`, "number",
    "Écart moyen entre les deux équipes à 15 minutes, quand les deux valeurs sont renseignées.",
    ({ games }) => mean(games, (item) => difference(timeStat(item.side.timeline, 15, key), timeStat(item.opposite.timeline, 15, key))))),
  metric<TeamSample>("lead15", "Victoire avec avance à 15 min", "percent", "Victoires parmi les parties avec un avantage en or mesuré à 15 minutes.",
    ({ games }) => rate(games.filter((item) => (difference(timeStat(item.side.timeline, 15, "gold"), timeStat(item.opposite.timeline, 15, "gold")) ?? 0) > 0))),
  firstObjective("firstBlood", "Premier sang", "firstBlood"),
  firstObjective("firstTower", "Première tour", "firstTower"),
  firstObjective("firstDragon", "Premier dragon", "firstDragon"),
  teamPerMinute("visionMin", "Vision/min", "vision"),
];

export function definitions(measures: Definition[]) {
  return measures.map(({ id, label, unit, formula }) => ({ id, label, unit, formula }));
}

export function metricsFor<T>(measures: Measure<T>[], sample: T) {
  return Object.fromEntries(measures.map(({ id, compute }) => [id, compute(sample)]));
}

export function seriesFor(matches: Fixture[], team: string) {
  const result: Series[] = [];
  for (const match of matches) {
    if (!match.settled || match.rawStatus === "cancelled" || match.rawStatus === "postponed") continue;
    const side = match.opponentOrder.indexOf(team);
    if (side < 0 || (match.winner === null && !match.drawn)) continue;
    result.push({
      match, result: match.drawn ? "draw" : match.winner === side ? "win" : "loss",
      score: match.opponents[side].score, opposingScore: match.opponents[1 - side].score,
    });
  }
  return result;
}

export function newestFirst<T extends TeamGame>(games: T[]) {
  return [...games].sort((a, b) => (b.match.date?.getTime() ?? 0) - (a.match.date?.getTime() ?? 0)
    || a.match.id.localeCompare(b.match.id) || b.game.number - a.game.number);
}

function groupedGames<T extends TeamGame>(games: T[], value: (game: T) => string | null) {
  const groups = new Map<string, T[]>();
  for (const game of games) {
    const label = value(game);
    if (!label) continue;
    const group = groups.get(label) ?? [];
    group.push(game);
    groups.set(label, group);
  }
  return groups;
}

function breakdownRows<T extends TeamGame>(groups: Map<string, T[]>, minimum: number) {
  return [...groups.entries()].filter(([, games]) => games.length >= minimum)
    .map(([label, games]) => {
      const wins = games.filter((game) => game.won).length;
      return { label, games: games.length, wins, losses: games.length - wins, rate: 100 * wins / games.length };
    })
    .sort((a, b) => b.games - a.games || a.label.localeCompare(b.label));
}

export function breakdown<T extends TeamGame>(games: T[], value: (game: T) => string | null, minimum = 1) {
  return breakdownRows(groupedGames(games, value), minimum);
}

export function playerChampions(games: PlayerGame[]) {
  const groups = groupedGames(games, (game) => game.player.champion);
  return breakdownRows(groups, 1).map((row) => ({ ...row, metrics: metricsFor(playerCombatMetrics, groups.get(row.label)!) }));
}

export function playerTrend(games: PlayerGame[]) {
  return breakdown(games, (game) => game.match.date ? dayOf(game.match.date).slice(0, 7) : null)
    .sort((a, b) => a.label.localeCompare(b.label)).slice(-12);
}
