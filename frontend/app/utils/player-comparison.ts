import type { StatRow } from "~/api/esports";

type Direction = "higher" | "lower";

// Volume, durée, variété du pool et parts de l'équipe ne départagent pas les joueurs.
const preference: Readonly<Record<string, Direction>> = {
  wins: "higher", losses: "lower", winRate: "higher",
  kills: "higher", deaths: "lower", assists: "higher", kda: "higher",
  kpg: "higher", dpg: "lower", apg: "higher", kp: "higher",
  csMin: "higher", goldMin: "higher", damageMin: "higher",
  csGame: "higher", goldGame: "higher", damageGame: "higher",
  blue: "higher", red: "higher", visionMin: "higher", wardsPlaced: "higher", wardsKilled: "higher",
  goldDiff10: "higher", csDiff10: "higher", xpDiff10: "higher",
  goldDiff15: "higher", csDiff15: "higher", xpDiff15: "higher",
  soloKills: "higher", soloDeaths: "lower", firstBlood: "higher",
};

export function betterPlayer(metric: string, entries: Pick<StatRow, "key" | "metrics">[]) {
  const direction = preference[metric];
  const [first, second] = entries;
  if (!direction || !first || !second) return null;
  const a = first.metrics[metric]?.value;
  const b = second.metrics[metric]?.value;
  if (a == null || b == null || a === b) return null;
  return (direction === "higher" ? a > b : a < b) ? first.key : second.key;
}
