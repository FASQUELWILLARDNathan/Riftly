import type { TeamLogoInfo } from "./client";

export type MatchState = "upcoming" | "live" | "finished" | "postponed" | "cancelled" | "unconfirmed";
export type DatePrecision = "confirmed" | "indicative" | "day" | "unknown";
export type Role = "top" | "jungle" | "mid" | "bot" | "support";
export type EntityType = "teams" | "players";
export type Api<T> = { data: T };
export type Pagination = { total: number; page: number; limit: number; pages: number };
export type Page<T> = Api<T[]> & { pagination: Pagination };
export type Option = { value: string; label: string };
export type Facets = { seasons: number[]; splits: Option[]; phases: Option[]; patches?: string[] };
export type Media = { label: string; url: string };

export interface Opponent extends TeamLogoInfo {
  key: string | null;
  id: number | null;
  score: number | null;
}

export interface Fixture {
  id: string;
  date: string | null;
  day: string | null;
  datePrecision: DatePrecision;
  league: string;
  leagueLabel: string;
  season: number | null;
  split: string | null;
  splitLabel: string | null;
  phase: string | null;
  phaseLabel: string | null;
  section: string | null;
  tournament: string | null;
  bestOf: number | null;
  patch: string | null;
  state: MatchState;
  winner: "1" | "2" | null;
  drawn: boolean;
  walkover: boolean;
  opponents: Opponent[];
  source: string;
  streams?: Media[];
  vods?: Media[];
}

export interface Day {
  day: string;
  total: number;
  matches: Fixture[];
}

export interface League {
  code: string;
  label: string;
  name: string;
  location: string;
  kind: "regional" | "international";
  seasons: number[];
  matches: number;
  icon: string | null;
  iconDark: string | null;
}

export type Dashboard = { timezone: string; today: Day; live: Fixture[]; next: Day[]; results: Day[]; leagues: League[] };
export type CalendarPage = Page<Fixture> & { timezone: string; options: Facets };

export interface Team extends TeamLogoInfo {
  key: string;
  pageid: number | null;
  league: string | null;
  region: string | null;
  status: string | null;
}

export interface Player {
  key: string;
  name: string;
  fullName: string | null;
  nationality: string | null;
  teamKey: string | null;
  teamName: string | null;
  role: Role | null;
  league: string | null;
  rosterDate: string | null;
  rosterSource: "directory" | "lineup" | null;
}

export type RosterPlayer = { key: string; name: string; role: Role | null };
export type Result = "win" | "loss" | "draw";
export type Definition = { id: string; label: string; unit: "number" | "percent" | "seconds"; formula: string };
export type Metric = { value: number | null; n: number; denominator?: number };
export type MetricSet = { definitions: Definition[]; metrics: Record<string, Metric>; patches: string[] };
export type StatRow = { key: string; name: string; context: string | null; metrics: Record<string, Metric> };
export type StatPage = Page<StatRow> & { season: number | null; options: Facets; definitions: Definition[]; sort: string };
export type PlayerPerformance = { players: (StatRow & { games: number })[]; definitions: Definition[] };
export type SplitResult = { label: string; wins: number; losses: number; games: number; rate: number | null };
export type ChampionStats = SplitResult & { metrics: Record<string, Metric> };
export type ChartPoint = { label: string; value: number | null; n: number };
export type SearchResult = { key: string; type: "team" | "player" | "league"; name: string; context: string | null };

export interface TeamProfile {
  team: Team;
  season: number | null;
  seasons: SplitResult[];
  roster: { players: RosterPlayer[]; date: string | null; source: "directory" | "lineup" | null };
  upcoming: Fixture | null;
  latest: Fixture | null;
  form: { result: Result; match: Fixture }[];
  history: Fixture[];
  stats: MetricSet;
  elo: ChartPoint[];
  champions: SplitResult[];
}

export interface PlayerProfile {
  player: Player;
  season: number | null;
  seasons: number[];
  history: { season: number | null; teamKey: string; teamName: string; role: Role | null; series: number }[];
  stats: MetricSet;
  champions: ChampionStats[];
  trend: SplitResult[];
  splits: { minimum: number; roles: SplitResult[]; sides: SplitResult[]; phases: SplitResult[]; patches: SplitResult[] };
  recent: { matchId: string; number: number; date: string | null; tournament: string | null; patch: string | null;
    teamKey: string; teamName: string; role: Role | null; champion: string | null; won: boolean;
    kills: number | null; deaths: number | null; assists: number | null }[];
}

export interface MatchDetail extends Fixture {
  lineups: RosterPlayer[][];
  headToHead: Fixture[];
  form: (Fixture & { result: Result | null })[][];
  previousLineups: ({ matchId: string; date: string | null; players: RosterPlayer[] } | null)[];
  games: {
    number: number; winner: "1" | "2" | null; duration: number | null; patch: string | null; vod: string | null;
    sides: { side: string | null; champions: string[]; gold: number | null; kills: number | null; deaths: number | null;
      assists: number | null; towers: number | null; dragons: number | null; barons: number | null;
      players: (RosterPlayer & { champion: string | null; kills: number | null; deaths: number | null; assists: number | null;
        cs: number | null; gold: number | null; damage: number | null })[] }[];
  }[];
}

export interface Standing {
  key: string;
  name: string;
  rank: number | null;
  wins: number;
  losses: number;
  draws: number;
  gamesWon: number | null;
  gamesLost: number | null;
}

export type BracketLane = "upper" | "lower" | "single" | "final";
export type BracketEdge = { from: string; to: string; outcome: "winner" | "loser" | "reset"; slot: 0 | 1 | null };
export type BracketMatch = Fixture & {
  label: string;
  lane: BracketLane;
  placement: "final" | "reset" | "third" | null;
  round: number | null;
  order: number | null;
  byeSlots: number[];
};

export interface CompetitionBracket {
  id: string;
  sourceId: string | null;
  tournamentId: string;
  league: string;
  season: number | null;
  split: string | null;
  phase: string | null;
  tournament: string;
  label: string;
  champion: Opponent | null;
  coverage: "graph" | "partial" | "list";
  matches: BracketMatch[];
  edges: BracketEdge[];
  related: { from: { id: string; label: string }; to: { id: string; label: string }; outcome: "winner" | "loser" }[];
  references: string[];
}

export interface LeagueHub {
  league: League;
  season: number | null;
  options: Facets;
  teams: Team[];
  next: Fixture[];
  results: Fixture[];
  matchCount: number;
  standings: { source: string; official: boolean; observedAt: string | null; groups: { label: string; rows: Standing[] }[] };
  brackets: CompetitionBracket[];
}

export interface Forecast {
  version: string;
  format: string | null;
  probability: number | null;
  display: number[] | null;
  calculatedAt: string | null;
  reliability: "high" | "medium" | "low" | null;
  coverage: number[];
  recent: number[];
  factors: { label: string; side: number; detail: string }[];
  reason: string;
}

export type ForecastRow = { match: Fixture; forecast: Forecast };
export type ModelScore = { n: number; brier: number | null; logLoss: number | null; calibration: { n: number; predicted: number; observed: number }[] };
export type ModelPeriod = { from: string; to: string; eligible: number; reference: ModelScore; elo: ModelScore; improved: ModelScore };
export type ForecastHistory = Page<ForecastRow & { result: number }> & {
  report: { version: string; validation: ModelPeriod; holdout: ModelPeriod };
  published: ModelScore;
};

export type Votes = { totalVotes: number; teamAVotes: number; teamBVotes: number; teamAPercent: number | null; teamBPercent: number | null };
