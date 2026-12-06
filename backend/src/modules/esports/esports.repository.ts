import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { canonicalLeague, leagues, textKey } from "./competitions";
import { calendarFixtures, roleOf, teamLookup, normalizeMatch, text, uniqueAliases, orientFor, type Fixture, type MatchRow, type TeamRecord } from "./match-data";

type PlayerRow = {
  pageid: string;
  pagename: string;
  id: string;
  alternateid: string | null;
  name: string;
  nationality: string | null;
  teampagename: string | null;
  teamtemplate: string | null;
  pageidteam: number | null;
  role: string | null;
  status: string | null;
};

export interface PlayerEntry {
  key: string;
  name: string;
  page: string;
  fullName: string | null;
  nationality: string | null;
  teamKey: string | null;
  teamName: string | null;
  role: string | null;
  league: string | null;
  rosterDate: string | null;
  rosterSource: "directory" | "lineup" | null;
}

export type TeamEntry = Omit<TeamRecord, "pageid"> & {
  key: string;
  pageid: number | null;
  league: string | null;
};

const providersWithNames = new Set<string>(leagues.map(({ code }) => code));

export async function readCatalogue() {
  const [rows, teams, players, overrides] = await Promise.all([
    prisma.$queryRaw<MatchRow[]>`
      SELECT objectname, match2id, match2bracketid, pagename, tournament, series, section,
        date, dateexact, status, finished, winner, walkover, resulttype, bestof, patch, iconurl, icondarkurl,
        match2bracketdata AS bracket,
        match2games->0->'extradata'->>'dateexact' AS "firstDateExact",
        match2games->0->>'date' AS "localDate",
        extradata->>'endedAt' AS "endedAt",
        CASE WHEN jsonb_typeof(match2games) = 'array' THEN jsonb_array_length(match2games) ELSE 0 END AS "gameCount",
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'name', o->'name', 'template', o->'template', 'score', o->'score', 'status', o->'status',
            'teamtemplate', jsonb_build_object(
              'page', o->'teamtemplate'->'page', 'name', o->'teamtemplate'->'name'
            ),
            'match2players', (
              SELECT jsonb_agg(jsonb_build_object('name', p->'name', 'displayname', p->'displayname', 'role', p->'extradata'->'role') ORDER BY player_index)
              FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o->'match2players') = 'array' THEN o->'match2players' ELSE '[]'::jsonb END)
                WITH ORDINALITY AS roster(p, player_index)
            )
          ) ORDER BY side_index)
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof(match2opponents) = 'array' THEN match2opponents ELSE '[]'::jsonb END)
            WITH ORDINALITY AS sides(o, side_index)
        ), match2opponents) AS opponents
      FROM matches
      WHERE lower(game) = 'leagueoflegends'
    `,
    prisma.$queryRaw<TeamRecord[]>`
      SELECT pageid, name, pagename, template, region, status, logourl, logodarkurl,
        textlesslogourl, textlesslogodarkurl, extradata->>'competesin' AS competition FROM team
    `,
    prisma.$queryRaw<PlayerRow[]>`
      SELECT pageid::text, pagename, id, alternateid, name, nationality, teampagename,
        teamtemplate, pageidteam, status, extradata->>'role' AS role
      FROM players
      WHERE game IS NULL OR game = '' OR lower(game) = 'leagueoflegends'
    `,
    prisma.esportsSchedule.findMany(),
  ]);
  const resolveTeam = teamLookup(teams);
  const schedules = new Map(overrides.map((override) => [override.matchObjectId, override]));
  const rawMatches = rows.map((row) => normalizeMatch(row, resolveTeam, schedules.get(row.objectname)));
  const originalMatches = new Map(rawMatches.map((row) => [row.id, row]));
  const { fixtures, aliases, members } = calendarFixtures(rawMatches);
  fixtures.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || a.id.localeCompare(b.id));
  const teamsByKey = new Map<string, TeamEntry>(teams.map((team) => {
    const key = String(team.pageid);
    const league = canonicalLeague(team.competition, team.competition, null);
    return [key, { ...team, key, league: providersWithNames.has(league) ? league : null }];
  }));
  const teamMatches = new Map<string, Fixture[]>();
  const playerMatches = new Map<string, Fixture[]>();
  const playerByAlias = uniqueAliases(players, (player) => [player.pagename]);
  const knownPlayers = new Map<string, PlayerEntry>(players.map((player) => {
    const rosterTeam = resolveTeam(player.teampagename, player.teamtemplate, null);
    const team = teamsByKey.get(String(player.pageidteam ?? rosterTeam?.pageid ?? ""));
    return [player.pageid, {
      key: player.pageid, name: player.id, page: player.pagename, fullName: text(player.name),
      nationality: text(player.nationality), teamKey: team?.key ?? null, teamName: team?.name ?? null,
      role: roleOf(player.role), league: team?.league ?? null, rosterDate: null, rosterSource: team ? "directory" : null,
    }];
  }));
  const resolvePlayer = (page: string) => playerByAlias.get(textKey(page))?.pageid ?? `wiki:${textKey(page)}`;

  for (const fixture of fixtures) {
    fixture.opponents.forEach((opponent, side) => {
      if (!opponent.key) return;
      const history = teamMatches.get(opponent.key) ?? [];
      history.push(fixture);
      teamMatches.set(opponent.key, history);
      const league = providersWithNames.has(fixture.league) && leagues.find((item) => item.code === fixture.league)?.kind === "regional" ? fixture.league : null;
      const team = teamsByKey.get(opponent.key);
      if (!team) {
        teamsByKey.set(opponent.key, { ...opponent, key: opponent.key, pageid: null, pagename: "", template: null,
          region: null, competition: null, league });
      } else if (!team.league && league) {
        team.league = league;
      }

      for (const player of fixture.roster[side]) {
        const key = resolvePlayer(player.page);
        const past = playerMatches.get(key) ?? [];
        if (past.at(-1)?.id !== fixture.id) past.push(fixture);
        playerMatches.set(key, past);
        const existing = knownPlayers.get(key);
        if (!existing) {
          knownPlayers.set(key, {
            key, name: player.name, page: player.page, fullName: null, nationality: null,
            teamKey: opponent.key, teamName: opponent.name, role: player.role, league: league ?? teamsByKey.get(opponent.key)?.league ?? null,
            rosterDate: fixture.date?.toISOString() ?? null, rosterSource: "lineup",
          });
        } else {
          existing.role ??= player.role;
          if (!existing.teamKey) {
            existing.teamKey = opponent.key;
            existing.teamName = opponent.name;
            existing.league = league ?? teamsByKey.get(opponent.key)?.league ?? null;
            existing.rosterDate = fixture.date?.toISOString() ?? null;
            existing.rosterSource = "lineup";
          }
        }
      }
    });
  }
  for (const player of knownPlayers.values()) player.league ??= teamsByKey.get(player.teamKey ?? "")?.league ?? null;
  return { fixtures, aliases, members, originalMatches, teamsByKey, teamMatches, playersByKey: knownPlayers, playerMatches, resolvePlayer };
}

export type Catalogue = Awaited<ReturnType<typeof readCatalogue>>;
let cached: { expires: number; read: Promise<Catalogue> } | undefined;

export function invalidateCatalogue() {
  cached = undefined;
}

export async function catalogue() {
  if (cached && Date.now() < cached.expires) return cached.read;
  const read = readCatalogue();
  cached = { expires: Date.now() + 60_000, read };
  try {
    return await read;
  } catch (error) {
    if (cached?.read === read) cached = undefined;
    throw error;
  }
}

export function resolveFixture(data: Catalogue, id: string) {
  const fixture = data.aliases.get(id);
  const original = data.originalMatches.get(id);
  return fixture && original ? orientFor(fixture, original) : null;
}

export interface GameRow {
  objectname: string;
  match2games: unknown;
  match2opponents: unknown;
  stream: unknown;
  links: unknown;
  vod: string | null;
}

export async function gameRows(fixtures: Fixture[], read: (rows: GameRow[]) => void) {
  const ids = [...new Set(fixtures.map((match) => match.dataId))];
  for (let offset = 0; offset < ids.length; offset += 240) {
    const rows = await prisma.$queryRaw<GameRow[]>`
      SELECT objectname, match2games, NULL AS match2opponents, NULL AS stream, NULL AS links, NULL AS vod
      FROM matches WHERE objectname IN (${Prisma.join(ids.slice(offset, offset + 240))})
    `;
    read(rows);
  }
}

export function gameDetailRows(fixtures: Fixture[]) {
  return prisma.$queryRaw<GameRow[]>`
    SELECT objectname, match2games, match2opponents, stream, links, vod FROM matches
    WHERE objectname IN (${Prisma.join([...new Set(fixtures.map((match) => match.dataId))])})
  `;
}
