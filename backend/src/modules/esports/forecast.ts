import { leagues } from "./competitions";
import { dayMs, stateOf, type Fixture } from "./match-data";
import type { Catalogue } from "./esports.repository";

const initialElo = 1500;
const kFactor = 24;
const competitive = new Set<string>([...leagues.map(({ code }) => code), "lta", "pcs", "vcs", "ewc", "lfl", "emea"]);
export const modelVersion = "rift-elo-form-v1";
const hasOrder = (match: Fixture) => Boolean(match.opponentOrder[0] && match.opponentOrder[1] && match.opponentOrder[0] !== match.opponentOrder[1]);
const eligibleCompetition = (match: Fixture) => competitive.has(match.league) && match.phase !== "exhibition";

export function availableAt(match: Fixture) {
  if (!match.date) return null;
  // The provider export has kickoffs, but no observed completion time for most series.
  return match.endedAt && +match.endedAt > +match.date ? +match.endedAt : +match.date + 36 * 3_600_000;
}

function priorIndex<T>(steps: T[], cutoff: number, time: (step: T) => number) {
  let low = 0;
  let high = steps.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (time(steps[middle]) < cutoff) low = middle + 1;
    else high = middle;
  }
  return low;
}

export const eloProbability = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));

type RatingStep = {
  time: number;
  match: Fixture;
  value: number;
  won: boolean;
  residual: number;
};
type Ratings = Map<string, RatingStep[]>;
type Target = Fixture & { date: Date; winner: 0 | 1 };

function usableResult(match: Fixture): match is Target {
  return Boolean(match.date && match.winner !== null && match.settled && hasOrder(match) && eligibleCompetition(match)
    && !match.walkover && match.rawStatus !== "cancelled" && match.rawStatus !== "postponed");
}

export function buildRatings(matches: Fixture[]): Ratings {
  const ratings: Ratings = new Map();
  const initial = matches.filter(usableResult).map((match) => ({ match, time: availableAt(match)! }));
  initial.sort((a, b) => a.time - b.time || a.match.id.localeCompare(b.match.id));
  for (const { match, time } of initial) {
    const [a, b] = match.opponentOrder as [string, string];
    const historyA = ratings.get(a) ?? [];
    const historyB = ratings.get(b) ?? [];
    const before = (history: RatingStep[]) => history[priorIndex(history, +match.date, (step) => step.time) - 1]?.value ?? initialElo;
    const expected = eloProbability(before(historyA), before(historyB));
    const residual = Number(match.winner === 0) - expected;
    historyA.push({ time, match, won: match.winner === 0, residual, value: (historyA.at(-1)?.value ?? initialElo) + kFactor * residual });
    historyB.push({ time, match, won: match.winner === 1, residual: -residual, value: (historyB.at(-1)?.value ?? initialElo) - kFactor * residual });
    ratings.set(a, historyA);
    ratings.set(b, historyB);
  }
  return ratings;
}

const ratingsCache = new WeakMap<Catalogue, Ratings>();
export function ratingsFor(data: Catalogue) {
  const existing = ratingsCache.get(data);
  if (existing) return existing;
  const ratings = buildRatings(data.fixtures);
  ratingsCache.set(data, ratings);
  return ratings;
}

export function ratingFor(ratings: Ratings, team: string, cutoff: number) {
  const history = ratings.get(team) ?? [];
  const n = priorIndex(history, cutoff, (step) => step.time);
  return n ? { value: history[n - 1].value, n } : undefined;
}

export function ratingTrend(ratings: Ratings, team: string, cutoff: number) {
  const history = ratings.get(team) ?? [];
  const n = priorIndex(history, cutoff, (step) => step.time);
  const months = new Map<string, { label: string; value: number; n: number }>();
  history.slice(0, n).forEach((step, index) => {
    const label = new Date(step.time).toISOString().slice(0, 7);
    months.set(label, { label, value: Math.round(step.value), n: index + 1 });
  });
  return [...months.values()].slice(-12);
}

function features(ratings: Ratings, team: string | null, cutoff: number) {
  const history = team ? ratings.get(team) ?? [] : [];
  const n = priorIndex(history, cutoff, (step) => step.time);
  const recent = history.slice(0, n).filter((step) => +step.match.date! >= cutoff - 180 * dayMs).slice(-10);
  let weight = 0;
  let adjusted = 0;
  for (const step of recent) {
    const importance = 2 ** (-(cutoff - +step.match.date!) / (45 * dayMs));
    weight += importance;
    adjusted += importance * step.residual;
  }
  return {
    history, n, recent,
    elo: history[n - 1]?.value ?? initialElo,
    form: weight ? adjusted / weight : 0,
    last: history[n - 1]?.match.date?.getTime() ?? 0,
  };
}

function estimates(a: ReturnType<typeof features>, b: ReturnType<typeof features>) {
  const count = Math.min(a.n, b.n);
  const shrink = count / (count + 5);
  const recentCoverage = Math.min(a.recent.length, b.recent.length, 6) / 6;
  const eloSignal = ((a.elo - b.elo) * Math.LN10 / 400) * shrink;
  const formSignal = (a.form - b.form) * recentCoverage;
  const improved = 1 / (1 + Math.exp(-(eloSignal + formSignal)));
  return { simple: eloProbability(a.elo, b.elo), improved, eloSignal, formSignal };
}

// Rejoue les pondérations historiques à date fixe et exclut les résultats indisponibles.
function reference(a: ReturnType<typeof features>, b: ReturnType<typeof features>, teamB: string | null, season: number | null) {
  const previous = a.history.slice(0, a.n).filter(({ match }) => teamB && match.opponentOrder.includes(teamB));
  const seasonH2H = previous.filter(({ match }) => match.season === season);
  const historic = (form: RatingStep[]) => form.length ? form.filter((step) => step.won).length / form.length : 0.5;
  const streak = (form: RatingStep[]) => {
    const newest = form.at(-1);
    if (!newest) return 0.5;
    let active = 0;
    for (const entry of [...form].reverse()) {
      if (entry.won !== newest.won || active === 5) break;
      active++;
    }
    return (1 + active / 5 * (newest.won ? 1 : -1)) / 2;
  };
  const formA = a.history.slice(Math.max(0, a.n - 10), a.n);
  const formB = b.history.slice(Math.max(0, b.n - 10), b.n);
  const seasonRate = historic(seasonH2H);
  const h2hRate = historic(previous.slice(-10));
  const first = 0.6 * seasonRate + 0.2 * historic(formA) + 0.1 * h2hRate + 0.1 * streak(formA);
  const second = 0.6 * (1 - seasonRate) + 0.2 * historic(formB) + 0.1 * (1 - h2hRate) + 0.1 * streak(formB);
  return first / (first + second);
}

export function legacyProbability(match: Fixture, ratings: Ratings, now: Date) {
  const cutoff = Math.min(+now, match.date?.getTime() ?? +now);
  const a = features(ratings, match.opponentOrder[0], cutoff);
  const b = features(ratings, match.opponentOrder[1], cutoff);
  return reference(a, b, match.opponentOrder[1], match.season);
}

function enough(a: ReturnType<typeof features>, b: ReturnType<typeof features>, cutoff: number) {
  return Math.min(a.n, b.n) >= 3 && Math.min(a.last, b.last) >= cutoff - 365 * dayMs;
}

export function forecast(match: Fixture, ratings: Ratings, now: Date) {
  const format = match.bestOf && match.bestOf % 2 === 1 ? `BO${match.bestOf}` : null;
  const empty = { version: modelVersion, format, probability: null, display: null, calculatedAt: null, reliability: null,
    coverage: [0, 0], recent: [0, 0], factors: [] as { label: string; side: number; detail: string }[], reason: "" };
  if (!match.date || !["confirmed", "indicative"].includes(match.precision)) return { ...empty, reason: "Horaire à confirmer." };
  if (stateOf(match, now) !== "upcoming" || +now >= +match.date) return { ...empty, reason: "Aucune estimation pré-match publiée pour cette série." };
  if (!hasOrder(match) || !format || !eligibleCompetition(match)) return { ...empty, reason: "Affiche, format ou compétition insuffisamment documentés." };
  const cutoff = +now;
  const [a, b] = match.opponentOrder.map((team) => features(ratings, team, cutoff));
  const coverage = [a.n, b.n];
  const recent = [a.recent.length, b.recent.length];
  if (!enough(a, b, cutoff)) return { ...empty, coverage, recent, reason: "Historique insuffisant pour les deux équipes." };
  const estimate = estimates(a, b);
  const probability = estimate.improved;
  const displayed = Math.round(100 * probability);
  const factors = [
    { label: "Elo des séries", signal: estimate.eloSignal, detail: `Écart de ${Math.round(Math.abs(a.elo - b.elo))} points Elo` },
    { label: "Forme ajustée aux adversaires", signal: estimate.formSignal, detail: `Écart ajusté de ${Math.round(100 * Math.abs(a.form - b.form))} points de pourcentage` },
  ].filter((factor) => Math.abs(factor.signal) > 0.001)
    .sort((first, second) => Math.abs(second.signal) - Math.abs(first.signal))
    .map(({ label, signal, detail }) => ({ label, side: signal >= 0 ? 0 : 1, detail }));
  const sample = Math.min(...coverage);
  const recentSample = Math.min(...recent);
  const reliability = sample >= 20 && recentSample >= 8 ? "high" : sample >= 10 && recentSample >= 4 ? "medium" : "low";
  return { ...empty, coverage, recent, probability, display: [displayed, 100 - displayed], factors, reliability,
    calculatedAt: now.toISOString() };
}

export type Forecast = ReturnType<typeof forecast>;

type Scored = { probability: number; result: number };
function score(items: Scored[]) {
  if (!items.length) return { n: 0, brier: null, logLoss: null, calibration: [] };
  let brier = 0;
  let logLoss = 0;
  const bins = Array.from({ length: 10 }, () => ({ n: 0, predicted: 0, observed: 0 }));
  for (const { probability, result } of items) {
    const clamped = Math.max(0.001, Math.min(0.999, probability));
    brier += (probability - result) ** 2;
    logLoss -= result * Math.log(clamped) + (1 - result) * Math.log(1 - clamped);
    const bin = bins[Math.min(9, Math.floor(probability * 10))];
    bin.n++;
    bin.predicted += probability;
    bin.observed += result;
  }
  return { n: items.length, brier: brier / items.length, logLoss: logLoss / items.length,
    calibration: bins.flatMap(({ n, predicted, observed }) => n >= 10 ? [{ n, predicted: predicted / n, observed: observed / n }] : []) };
}

export function evaluate(matches: Fixture[], ratings: Ratings, now: Date) {
  const period = (from: number, to: number) => {
    const referenceScores: Scored[] = [];
    const simpleScores: Scored[] = [];
    const improvedScores: Scored[] = [];
    let eligible = 0;
    for (const match of matches) {
      if (!usableResult(match) || !match.bestOf || match.bestOf % 2 !== 1 || match.precision === "day"
        || +match.date < from || +match.date >= to || availableAt(match)! >= +now) continue;
      eligible++;
      const cutoff = +match.date;
      const a = features(ratings, match.opponentOrder[0], cutoff);
      const b = features(ratings, match.opponentOrder[1], cutoff);
      if (!enough(a, b, cutoff)) continue;
      const estimate = estimates(a, b);
      const result = Number(match.winner === 0);
      referenceScores.push({ probability: reference(a, b, match.opponentOrder[1], match.season), result });
      simpleScores.push({ probability: estimate.simple, result });
      improvedScores.push({ probability: estimate.improved, result });
    }
    return { from: new Date(from).toISOString(), to: new Date(to).toISOString(), eligible,
      reference: score(referenceScores), elo: score(simpleScores), improved: score(improvedScores) };
  };
  return { version: modelVersion, validation: period(Date.UTC(2025, 0, 1), Date.UTC(2026, 0, 1)),
    holdout: period(Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1)) };
}

export const evaluatePublished = score;
