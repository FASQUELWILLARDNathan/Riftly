import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { catalogue, invalidateCatalogue } from "./esports.repository";
import { competitionOf } from "./competitions";
import { bracketsFor } from "./brackets";
import { buildRatings, forecast, ratingFor } from "./forecast";
import { gamesOf } from "./games";
import { calendarFixtures, dayOf, endOfDay, normalizeMatch, orientFor, stateOf, teamLookup, type MatchRow } from "./match-data";
import { metricsFor, playerChampions, playerMetrics, seriesFor, teamMetrics, type PlayerGame } from "./stats";
import { publicTeam } from "../../lib/team-logos";

const resolve = teamLookup([]);
const timestamp = (value: string) => new Date(value);
function row(changes: Partial<MatchRow> = {}): MatchRow {
  return {
    objectname: "original-vote-key", match2id: "provider-match", match2bracketid: null,
    pagename: "LEC/2026/Summer/Regular_Season", tournament: "LEC 2026 Summer", series: "LEC", section: "Week 1",
    date: timestamp("2026-07-18T16:00:00Z"), dateexact: true, firstDateExact: null, localDate: null,
    status: null, finished: false, winner: null, walkover: null, resulttype: null, bestof: 3, patch: null,
    gameCount: 0, bracket: null, iconurl: null, icondarkurl: null, endedAt: null,
    opponents: [{ name: "Alpha", score: -1 }, { name: "Bravo", score: -1 }], ...changes,
  };
}

function bracketFixture(id: string, data: Record<string, unknown>, changes: Partial<MatchRow> = {}) {
  return normalizeMatch(row({ objectname: id, match2id: id, match2bracketid: "draw",
    pagename: "LEC/2026/Summer/Playoffs", section: "Playoffs", bracket: { type: "bracket", ...data }, ...changes }), resolve);
}

test("le tableau exploite les ports Liquipedia et distingue gagnant, perdant et équipes exemptes", () => {
  const upper = bracketFixture("draw_R01-M001", { header: "!u2!1", loserto: "R02-M001", upperMatchId: "R03-M001" },
    { winner: "1", opponents: [{ name: "Alpha" }, { name: "Bravo" }] });
  const lower = bracketFixture("draw_R02-M001", { inheritedheader: "!l2!2", bracketsection: "lower",
    coordinates: { roundIndex: 1, matchIndexInRound: 0 } },
    { opponents: [{ name: "BYE" }, { name: "TBD" }] });
  const final = bracketFixture("draw_R03-M001", { inheritedheader: "!u1!3", lowerMatchIds: [upper.id, lower.id],
    loweredges: [{ lowerMatchIndex: 0, opponentIndex: 1 }, { lowerMatchIndex: 1, opponentIndex: 0 }] });
  const [bracket] = bracketsFor([final, lower, upper], timestamp("2026-07-18T16:30:00Z"));
  assert.deepEqual(bracket.edges, [
    { from: upper.id, to: final.id, outcome: "winner", slot: 0 },
    { from: lower.id, to: final.id, outcome: "winner", slot: 1 },
    { from: upper.id, to: lower.id, outcome: "loser", slot: null },
  ]);
  assert.equal(bracket.matches.find((match) => match.id === lower.id)?.label, "Finale du tableau inférieur");
  assert.deepEqual(bracket.matches.find((match) => match.id === lower.id)?.byeSlots, [0]);
  assert.equal(bracket.matches.find((match) => match.id === lower.id)?.opponents[1].key, null);
});

test("le reset conditionnel et les perdants des demi-finales sont liés sans deviner le champion", () => {
  const a = bracketFixture("a", { header: "!r2!x" });
  const b = bracketFixture("b", { header: "!r2!x" });
  const final = bracketFixture("f", { header: "!u1!x", toupper: a.id, tolower: b.id, thirdplace: "third", bracketreset: "reset" },
    { winner: "1" });
  const third = bracketFixture("third", { header: "!tp" });
  const pending = bracketFixture("reset", {}, { date: null });
  const [pendingBracket] = bracketsFor([a, b, final, third, pending], timestamp("2026-07-18T12:00:00Z"));
  assert.equal(pendingBracket.champion, null);
  assert.deepEqual(pendingBracket.edges.filter((edge) => edge.to === "third").map((edge) => edge.outcome), ["loser", "loser"]);
  assert.deepEqual(pendingBracket.edges.find((edge) => edge.to === "reset"), { from: "f", to: "reset", outcome: "reset", slot: null });
  const played = bracketFixture("reset", {}, { winner: "2", finished: true });
  const [completed] = bracketsFor([a, b, final, third, played], timestamp("2026-07-18T20:00:00Z"));
  assert.equal(completed.champion?.name, "Bravo");
  assert.equal(completed.matches.find((match) => match.id === "reset")?.placement, "reset");
});

test("les splits restent distincts et les références absentes ne créent aucune liaison", () => {
  const spring = bracketFixture("spring", { header: "!r2!x", upperMatchId: "R02-M001" },
    { tournament: "LEC 2026 Spring", pagename: "LEC/2026/Spring/Playoffs" });
  const summer = bracketFixture("draw_R02-M001", { header: "Final" }, { status: "live" });
  const unattached = bracketFixture("other", { tolower: spring.id });
  const [one, two] = bracketsFor([spring, summer, unattached], timestamp("2026-07-18T16:30:00Z"));
  assert.notEqual(one.id, two.id);
  assert.equal(one.label, "LEC 2026 Spring — Playoffs");
  assert.equal(two.label, "LEC 2026 Summer — Playoffs");
  assert.equal(one.coverage, "list");
  assert.equal(two.coverage, "list");
  assert.deepEqual(two.edges, []);
  assert.equal(two.matches.find((match) => match.id === summer.id)?.state, "live");
});

test("un passage explicite d’une phase à l’autre reste consultable dans les deux tableaux", () => {
  const qualifier = bracketFixture("play-in", { winnerto: "main_R01-M001", qualwin: "true" },
    { pagename: "LEC/2026/Summer/Play-In", section: "Play-In" });
  const playoffs = bracketFixture("main_R01-M001", { header: "Semifinals" }, { match2bracketid: "main" });
  const [first, second] = bracketsFor([qualifier, playoffs], timestamp("2026-07-18T16:30:00Z"));
  assert.equal(first.phase, "play-in");
  assert.equal(second.phase, "playoffs");
  assert.deepEqual(first.edges, []);
  assert.deepEqual(second.edges, []);
  assert.deepEqual(first.related.map(({ from, to, outcome }) => [from.id, to.id, outcome]), [[qualifier.id, playoffs.id, "winner"]]);
  assert.deepEqual(first.related, second.related);
});

test("le catalogue relit les matchs modifiés et conserve les données des matchs inchangés", async (context) => {
  const first = { ...row({ objectname: "first", match2id: "first" }), revision: "1" };
  const ongoing = { ...row({ objectname: "ongoing", match2id: "ongoing" }), revision: "1" };
  const removed = { ...row({ objectname: "removed", match2id: "removed" }), revision: "1" };
  let matches = [first, ongoing, removed];
  const fullReads: (string[] | undefined)[] = [];
  let versionReads = 0;

  const schedules = prisma.esportsSchedule;
  const findMany = schedules.findMany;
  schedules.findMany = context.mock.fn(async () => []) as unknown as typeof findMany;
  context.after(() => { schedules.findMany = findMany; });
  context.mock.method(prisma, "$queryRaw", async (query: TemplateStringsArray, ...values: unknown[]) => {
    const sql = Prisma.sql(query, ...values);
    if (!sql.text.includes("FROM matches")) return [];
    if (!sql.text.includes("AS bracket")) {
      versionReads++;
      return matches.map(({ objectname, revision }) => ({ objectname, revision }));
    }
    const ids = sql.values[0] as string[] | undefined;
    fullReads.push(ids);
    return ids ? matches.filter(({ objectname }) => ids.includes(objectname)) : matches;
  });

  const initial = await catalogue();
  invalidateCatalogue();
  const [refreshed, concurrent] = await Promise.all([catalogue(), catalogue()]);
  assert.equal(refreshed, initial);
  assert.equal(concurrent, initial);
  assert.equal(versionReads, 1);

  const added = { ...row({ objectname: "added", match2id: "added" }), revision: "1" };
  matches = [first, { ...ongoing, revision: "2", finished: true, winner: "2" }, added];
  invalidateCatalogue();
  const updated = await catalogue();
  assert.deepEqual(fullReads, [undefined, ["ongoing", "added"]]);
  assert.equal(updated.originalMatches.get("first"), initial.originalMatches.get("first"));
  assert.equal(updated.aliases.get("ongoing")?.winner, 1);
  assert.ok(updated.aliases.has("added"));
  assert.ok(!updated.aliases.has("removed"));
});

test("les quatre variantes du catalogue priment sur les images Liquipedia, sans repli externe", () => {
  const catalogTeam = {
    pageid: 2146, name: "G2 Esports", pagename: "G2_Esports", template: null,
    region: null, status: null, competition: null,
    logourl: "http://legacy-assets.example/assets/teams/team_2146_logo.png",
    logodarkurl: "http://127.0.0.1:3070/assets/teams/team_2146_logodark.png",
    textlesslogourl: "/assets/teams/team_2146_textlesslogo.png",
    textlesslogodarkurl: "/api/assets/assets/teams/team_2146_textlesslogodark.png",
  };
  const wikiImages = {
    page: "G2_Esports", name: "G2 Esports",
    imageurl: "https://liquipedia.net/commons/images/G2.png",
    imagedarkurl: "https://liquipedia.net/commons/images/G2_dark.png",
  };
  const teams = row({ opponents: [{ name: "G2 Esports", teamtemplate: wikiImages }, { name: "Bravo" }] });
  const [opponent] = normalizeMatch(teams, teamLookup([catalogTeam])).opponents.map(publicTeam);
  assert.equal(opponent.id, 2146);
  assert.equal(opponent.logourl, "/api/assets/assets/teams/team_2146_logo.png");
  assert.equal(opponent.logodarkurl, "/api/assets/assets/teams/team_2146_logodark.png");
  assert.equal(opponent.textlesslogourl, "/api/assets/assets/teams/team_2146_textlesslogo.png");
  assert.equal(opponent.textlesslogodarkurl, "/api/assets/assets/teams/team_2146_textlesslogodark.png");

  const [wikiOnly] = normalizeMatch(teams, resolve).opponents.map(publicTeam);
  assert.equal(wikiOnly.logourl, null);
  assert.equal(wikiOnly.logodarkurl, null);
  assert.equal(publicTeam({ ...catalogTeam, logourl: wikiImages.imageurl }).logourl, null);
});

test("Red Bull League of Its Own 2026 garde l’identifiant du vote et donne priorité à l’horaire confirmé", () => {
  const event = { tournament: "Red Bull League of Its Own 2026", pagename: "Red_Bull_League_of_Its_Own/2026",
    series: "Red Bull League of Its Own", section: "First Showmatch", bestof: 1 };
  const midnight = normalizeMatch(row({ ...event, objectname: "01-original-votes", match2id: "wiki-1",
    date: timestamp("2026-12-06T00:00:00Z"), dateexact: false, firstDateExact: "true", status: "live" }), resolve);
  const confirmed = normalizeMatch(row({ ...event, objectname: "02-confirmed-row", match2id: "wiki-2",
    date: timestamp("2026-12-06T00:00:00Z"), dateexact: false,
    opponents: [{ name: "Bravo", score: -1 }, { name: "Alpha", score: -1 }] }), resolve, {
    startsAt: timestamp("2026-12-06T17:00:00Z"), datePrecision: "confirmed", fixtureId: "official-1", status: null, source: "Calendrier officiel",
  });
  const afternoon = timestamp("2026-12-06T14:00:00Z");
  assert.equal(midnight.precision, "day");
  assert.notEqual(stateOf(midnight, afternoon), "live");
  const { fixtures, aliases } = calendarFixtures([midnight, confirmed]);
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].id, midnight.id);
  assert.equal(fixtures[0].date?.toISOString(), "2026-12-06T17:00:00.000Z");
  assert.equal(stateOf(fixtures[0], afternoon), "upcoming");
  assert.equal(stateOf(fixtures[0], timestamp("2026-12-06T17:30:00Z")), "unconfirmed");
  assert.equal(aliases.get(confirmed.id)?.id, midnight.id);
  assert.equal(orientFor(fixtures[0], confirmed).opponents[0].name, "Bravo");
  const rematch = { ...confirmed, id: "03-rematch", fixtureId: null, sourceId: "wiki-3", section: "Second Showmatch" };
  assert.equal(calendarFixtures([midnight, confirmed, rematch]).fixtures.length, 2);
});

test("un report à date inconnue l’emporte sur le créneau du même match", () => {
  const original = normalizeMatch(row(), resolve);
  const updated = normalizeMatch(row({ objectname: "additional-schedule" }), resolve, {
    startsAt: null, datePrecision: "unknown", fixtureId: "external-1", status: "postponed", source: "Organisateur",
    observedAt: timestamp("2026-07-17T17:00:00Z"),
  });
  const { fixtures } = calendarFixtures([original, updated]);
  assert.equal(fixtures.length, 1);
  assert.equal(fixtures[0].date, null);
  assert.equal(stateOf(fixtures[0], timestamp("2026-07-18T17:00:00Z")), "postponed");
});

test("la classification conserve les saisons de transition et le jour local", () => {
  const source = { pagename: "LTA/North/2025/Split_2/Playoffs", tournament: "LTA North 2025 Split 2", series: "LoL Championship of The Americas", section: "Playoffs", date: null, bracketType: "bracket" };
  assert.deepEqual(competitionOf(source), { league: "lcs", season: 2025, split: "split-2", splitLabel: "Split 2", phase: "playoffs", phaseLabel: "Playoffs" });
  assert.equal(competitionOf({ ...source, tournament: "LTA South 2025 Split 2" }).league, "cblol");
  assert.equal(competitionOf({ ...source, tournament: "LTA 2025 Championship" }).league, "lta");
  assert.equal(dayOf(timestamp("2026-03-29T22:30:00Z")), "2026-03-30");
  assert.equal(new Date(endOfDay("2026-03-29")).toISOString(), "2026-03-29T22:00:00.000Z");
});

test("les résultats importés et les dénominateurs restent distincts des parties non documentées", () => {
  const fixture = normalizeMatch(row({ winner: "1", gameCount: 2,
    opponents: [{ name: "Alpha", score: 2 }, { name: "Bravo", score: 0 }] }), resolve);
  assert.equal(stateOf(fixture, timestamp("2026-07-19T13:00:00Z")), "finished");
  const [game] = gamesOf(fixture, [
    { winner: "1", length: "30:00", opponents: [
      { side: "blue", stats: { kills: 12, gold: 60000, dragons: 3 },
        players: [{ player: "PlayerA", displayName: "Player A", role: "middle", character: "Ahri", kills: 4, deaths: 0, assists: 6, creepscore: 120, gold: 15000 }] },
      { side: "red", stats: { kills: 5, dragons: 1 } },
    ] }, { winner: "", length: "", opponents: [] },
  ]);
  assert.ok(game);
  const [side, opposite] = game.sides;
  const player = side.players[0];
  assert.equal(player.role, "mid");
  const observation: PlayerGame = { match: fixture, game, side, opposite, player, teamKey: "wiki:alpha", teamName: "Alpha", won: true };
  const individual = metricsFor(playerMetrics, [observation]);
  assert.deepEqual(individual.kda, { value: 10, n: 1 });
  assert.deepEqual(individual.csMin, { value: 4, n: 1, denominator: 30 });
  assert.deepEqual(individual.kp, { value: 100 * (10 / 12), n: 1, denominator: 12 });
  assert.deepEqual(individual.visionMin, { value: null, n: 0 });
  const partialGame = { ...observation, game: { ...game, number: 2 }, won: false,
    player: { ...player, kills: 2, deaths: 3, assists: null } };
  const champions = playerChampions([observation, partialGame, { ...observation, player: { ...player, champion: null } }]);
  assert.deepEqual(champions, [{
    label: "Ahri", games: 2, wins: 1, losses: 1, rate: 50,
    metrics: { kda: { value: 10, n: 1 }, kpg: { value: 3, n: 2 }, dpg: { value: 1.5, n: 2 }, apg: { value: 6, n: 1 } },
  }]);
  const team = metricsFor(teamMetrics, { games: [observation], series: seriesFor([fixture], "wiki:alpha") });
  assert.equal(team.series.value, 1);
  assert.equal(team.games.value, 2);
  assert.deepEqual(team.dragonControl, { value: 75, n: 1, denominator: 4 });
});

test("les résultats simultanés, futurs et non encore disponibles ne changent pas la probabilité pré-match", () => {
  const now = timestamp("2026-07-18T15:00:00Z");
  const target = normalizeMatch(row(), resolve);
  const histories = Array.from({ length: 5 }, (_, index) => {
    const date = timestamp(`2026-07-0${index + 1}T12:00:00Z`);
    return [
      normalizeMatch(row({ objectname: `alpha-${index}`, date, winner: "1",
        opponents: [{ name: "Alpha" }, { name: "Charlie" }] }), resolve),
      normalizeMatch(row({ objectname: `bravo-${index}`, date, winner: "2",
        opponents: [{ name: "Bravo" }, { name: "Delta" }] }), resolve),
    ];
  }).flat();
  const notYetKnown = [target.date!, timestamp("2026-07-18T12:00:00Z"), timestamp("2026-07-19T10:00:00Z")]
    .map((date, index) => normalizeMatch(row({ objectname: `late-${index}`, date, winner: "2" }), resolve));
  const baseline = forecast(target, buildRatings(histories), now);
  const ratings = buildRatings([...histories, ...notYetKnown].reverse());
  const observed = forecast(target, ratings, now);
  assert.equal(observed.probability, baseline.probability);
  assert.equal(ratingFor(ratings, "wiki:alpha", +now)?.n, 5);
  assert.deepEqual(observed.coverage, [5, 5]);
  assert.equal(observed.display?.reduce((a, b) => a + b), 100);
  assert.ok(observed.factors.length > 0);
  assert.equal(forecast(target, ratings, target.date!).probability, null);
});
