import { textKey } from "./competitions";
import { array, nonNegative, number, position, record, roleOf, text, url, type Fixture } from "./match-data";

type StatFields = Record<string, unknown>;

export function durationSeconds(value: unknown) {
  const raw = text(value);
  if (!raw) return nonNegative(value) || null;
  const parts = raw.split(":").map(Number);
  if (parts.length === 1) return nonNegative(value) || null;
  if (parts.length > 3 || !/^\d+:\d{2}(?::\d{2})?$/.test(raw) || parts.slice(1).some((part) => part >= 60)) return null;
  return parts.reduce((seconds, part) => seconds * 60 + part, 0) || null;
}

function playerOf(value: unknown) {
  const entry = record(value);
  const page = text(entry.player);
  if (!page || /^(tbd|unknown|n\/a)$/i.test(page)) return null;
  return {
    page, name: text(entry.displayName) ?? page.replaceAll("_", " "), role: roleOf(entry.role),
    champion: text(entry.character),
    kills: nonNegative(entry.kills), deaths: nonNegative(entry.deaths), assists: nonNegative(entry.assists),
    cs: nonNegative(entry.creepscore), gold: nonNegative(entry.gold), damage: nonNegative(entry.damagedone),
    vision: nonNegative(entry.visionScore), wardsPlaced: nonNegative(entry.wardsPlaced),
    wardsKilled: nonNegative(entry.wardsKilled), soloKills: nonNegative(entry.soloKills), soloDeaths: nonNegative(entry.soloDeaths),
    firstBlood: gameFlag(entry.firstBlood), timeline: record(entry.timeline),
  };
}

export type GamePlayer = NonNullable<ReturnType<typeof playerOf>>;

export function gameFlag(value: unknown) {
  if (value === true || value === 1 || value === "1" || value === "true") return 1;
  if (value === false || value === 0 || value === "0" || value === "false") return 0;
  return null;
}

export function completeSum(players: GamePlayer[], key: "gold" | "damage" | "cs" | "vision") {
  if (players.length !== 5) return null;
  let total = 0;
  for (const player of players) {
    const value = player[key];
    if (value === null) return null;
    total += value;
  }
  return total;
}

function sideOf(value: unknown, fallbackPlayers: unknown[], extra: StatFields, index: number) {
  const side = record(value);
  const stats = record(side.stats);
  const declared = text(side.side ?? extra[`team${index + 1}side`])?.toLowerCase();
  const picks = array(side.picks).map(text).filter((pick): pick is string => !!pick);
  const ownPlayers = array(side.players);
  const players = new Map<string, GamePlayer>();
  for (const entry of [...fallbackPlayers, ...ownPlayers]) {
    const player = playerOf(entry);
    if (player) players.set(textKey(player.page), player);
  }
  const roster = [...players.values()];
  const objectives = record(extra[`team${index + 1}objectives`]);
  return {
    side: declared === "red" || declared === "blue" ? declared : null,
    players: roster,
    champions: picks.length ? picks : Array.from({ length: 5 }, (_, slot) => text(extra[`team${index + 1}champion${slot + 1}`]))
      .filter((pick): pick is string => !!pick),
    kills: nonNegative(stats.kills), deaths: nonNegative(stats.deaths), assists: nonNegative(stats.assists),
    gold: nonNegative(stats.gold) ?? completeSum(roster, "gold"),
    damage: nonNegative(stats.damage) ?? completeSum(roster, "damage"), cs: nonNegative(stats.cs) ?? completeSum(roster, "cs"),
    vision: nonNegative(stats.visionScore) ?? completeSum(roster, "vision"),
    towers: nonNegative(stats.towers ?? objectives.towers), inhibitors: nonNegative(stats.inhibitors ?? objectives.inhibitors),
    dragons: nonNegative(stats.dragons ?? objectives.dragons), heralds: nonNegative(stats.heralds ?? objectives.heralds),
    barons: nonNegative(stats.barons ?? objectives.barons), grubs: nonNegative(stats.grubs ?? objectives.grubs),
    firstBlood: gameFlag(stats.firstBlood), firstTower: gameFlag(stats.firstTower), firstDragon: gameFlag(stats.firstDragon),
    timeline: record(side.timeline ?? stats.timeline),
  };
}

export type GameSide = ReturnType<typeof sideOf>;

export function gamesOf(match: Fixture, payload: unknown, original?: Fixture) {
  const swapped = original && original.opponentOrder[0] && original.opponentOrder[0] === match.opponentOrder[1]
    && original.opponentOrder[1] === match.opponentOrder[0];
  return array(payload).flatMap((value, index) => {
    const game = record(value);
    const winner = position(game.winner);
    const extra = record(game.extradata);
    const sides = array(game.opponents);
    const participants = Object.entries(record(game.participants));
    const side = (slot: 0 | 1) => sideOf(sides[slot],
      participants.filter(([key]) => key.startsWith(`${slot + 1}_`)).map(([, entrant]) => entrant), extra, slot);
    const played = winner !== null && !text(game.walkover) && textKey(text(game.resulttype) ?? "") !== "default";
    const inProgress = ["live", "ongoing", "in progress"].includes(textKey(text(game.status) ?? ""));
    if (!played && !inProgress) return [];
    return [{
      number: number(game.match2gameid) ?? index + 1,
      winner: !played ? null : swapped ? (winner === 0 ? 1 : 0) : winner,
      patch: text(game.patch) ?? match.patch,
      duration: durationSeconds(game.length), vod: url(game.vod),
      sides: swapped ? [side(1), side(0)] as const : [side(0), side(1)] as const,
    }];
  });
}

export type Game = ReturnType<typeof gamesOf>[number];

export function publicGame(game: Game, playerKey: (page: string) => string) {
  return {
    number: game.number, winner: game.winner === null ? null : String(game.winner + 1),
    duration: game.duration, patch: game.patch, vod: game.vod,
    sides: game.sides.map((side) => ({
      side: side.side, champions: side.champions, gold: side.gold, kills: side.kills, deaths: side.deaths,
      assists: side.assists, towers: side.towers, dragons: side.dragons, barons: side.barons,
      players: side.players.map(({ page, name, role, champion, kills, deaths, assists, cs, gold, damage }) =>
        ({ key: playerKey(page), name, role, champion, kills, deaths, assists, cs, gold, damage })),
    })),
  };
}
