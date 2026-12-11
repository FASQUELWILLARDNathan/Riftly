import type { Definition, Fixture, Metric, Role, SearchResult } from "~/api/esports";

export const timezone = "Europe/Paris";
export const roleLabels: Record<Role, string> = { top: "Top", jungle: "Jungle", mid: "Mid", bot: "Bot", support: "Support" };
export const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
export const states = {
  upcoming: "À venir", live: "En direct", finished: "Terminé",
  postponed: "Reporté", cancelled: "Annulé", unconfirmed: "À confirmer",
};

export const fixturePath = (id: string) => `/matchs/${encodeURIComponent(id)}`;
export const entityPath = (type: SearchResult["type"], key: string) =>
  `/${{ team: "equipes", player: "joueurs", league: "ligues" }[type]}/${encodeURIComponent(key)}`;

export function dateLabel(date: string, withTime = false) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: timezone, day: "numeric", month: "short", year: "numeric",
    hour: withTime ? "2-digit" : undefined, minute: withTime ? "2-digit" : undefined }).format(new Date(date));
}

export function dayLabel(day: string | null, short = false) {
  if (!day) return "Date à confirmer";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: short ? "short" : "long",
    day: "numeric", month: short ? "short" : "long" }).format(new Date(`${day}T12:00:00Z`));
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(+date)) return day;
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function todayInParis() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function fixtureTime(match: Fixture) {
  if (!match.date) return "Date à confirmer";
  if (match.datePrecision === "day") return "Horaire à confirmer";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(match.date));
}

export function fixtureScore(match: Fixture) {
  const [a, b] = match.opponents;
  return ["finished", "live"].includes(match.state) && a?.score != null && b?.score != null
    ? [a.score, b.score] as const
    : null;
}

const numeric = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export const formatNumber = (value: number) => numeric.format(value);

export function metricValue(value: number, unit: Definition["unit"]) {
  if (unit === "seconds") return `${Math.floor(value / 60)} min ${String(Math.floor(value % 60)).padStart(2, "0")} s`;
  return unit === "percent" ? `${formatNumber(value)} %` : formatNumber(value);
}

export function metricText(metric: Metric | undefined, unit: Definition["unit"]) {
  return metric?.value == null ? "Donnée indisponible" : metricValue(metric.value, unit);
}

const championImageIds: Record<string, string> = {
  belveth: "Belveth", chogath: "Chogath", kaisa: "Kaisa", khazix: "Khazix",
  leblanc: "Leblanc", wukong: "MonkeyKing", nunuwillump: "Nunu",
  renataglasc: "Renata", velkoz: "Velkoz",
};

export function championIconUrl(name: string) {
  const compact = name.replace(/[^a-z0-9]/gi, "");
  const id = championImageIds[compact.toLowerCase()] ?? compact;
  return `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/${id}.png`;
}
