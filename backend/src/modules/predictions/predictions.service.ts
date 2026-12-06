import { prisma } from "../../lib/prisma";
import { matchContext } from "../esports/calendar.service";
import { catalogue, resolveFixture } from "../esports/esports.repository";
import { legacyProbability, ratingsFor } from "../esports/forecast";

export interface PredictionReason {
  type: "positive" | "negative";
  label: string;
}

export interface PredictionResult {
  favoredTeam: string;
  confidence: number;
  reasons: Record<string, PredictionReason[]>;
}

export interface UserVoteBreakdown {
  totalVotes: number;
  teamAVotes: number;
  teamBVotes: number;
  teamAPercent: number | null;
  teamBPercent: number | null;
}

export async function predictMatch(objectname: string): Promise<PredictionResult | null> {
  const data = await catalogue();
  const match = resolveFixture(data, objectname);
  if (!match || match.opponentOrder.some((key) => !key)) return null;
  const probability = Math.round(100 * legacyProbability(match, ratingsFor(data), new Date()));
  const side = probability >= 50 ? 0 : 1;
  const { form, headToHead } = matchContext(data, match);
  const reasons = Object.fromEntries(match.opponents.map((team, index) => {
    const entries: PredictionReason[] = [];
    for (const [label, matches] of [["Dernières séries", form[index]], ["Confrontations directes", headToHead]] as const) {
      const evaluated = matches.filter((entry) => entry.winner !== null);
      if (!evaluated.length) continue;
      const wins = evaluated.filter((entry) => entry.opponentOrder[entry.winner!] === team.key).length;
      entries.push({ type: wins >= evaluated.length / 2 ? "positive" : "negative", label: `${label} · ${wins}/${evaluated.length} victoires` });
    }
    return [team.name, entries];
  }));
  return { favoredTeam: match.opponents[side].name, confidence: side === 0 ? probability : 100 - probability, reasons };
}

export async function voteAliases(objectname: string) {
  const data = await catalogue();
  const orientations = new Map<string, boolean>([[objectname, false]]);
  const canonical = data.aliases.get(objectname);
  const match = resolveFixture(data, objectname);
  if (!canonical || !match || match.opponentOrder.some((key) => !key)) return { canonicalId: objectname, orientations };
  for (const member of data.members.get(canonical.id) ?? []) {
    if (member.id === objectname) continue;
    const [a, b] = member.opponentOrder;
    const [first, second] = match.opponentOrder;
    if (a === first && b === second) orientations.set(member.id, false);
    if (a === second && b === first) orientations.set(member.id, true);
  }
  return { canonicalId: orientations.has(canonical.id) ? canonical.id : objectname, orientations };
}

export async function previousVote(userId: string, orientations: Map<string, boolean>) {
  return prisma.webPrediction.findFirst({
    where: { userId, matchObjectId: { in: [...orientations.keys()] } },
    select: { matchObjectId: true, predictedWinner: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export function orientVote(choice: number, reversed: boolean | undefined) {
  return reversed && (choice === 1 || choice === 2) ? 3 - choice : choice;
}

function voteShares(teamAVotes: number, teamBVotes: number): UserVoteBreakdown {
  const totalVotes = teamAVotes + teamBVotes;
  const teamAPercent = totalVotes ? Math.round((teamAVotes / totalVotes) * 100) : null;
  return { totalVotes, teamAVotes, teamBVotes, teamAPercent, teamBPercent: teamAPercent === null ? null : 100 - teamAPercent };
}

export async function getUserVoteBreakdown(objectname: string, includeAliases = false): Promise<UserVoteBreakdown | null> {
  const match = await prisma.match.findFirst({
    where: { objectname, game: { equals: "leagueoflegends", mode: "insensitive" } },
    select: { objectname: true },
  });
  if (!match) return null;
  const orientations = includeAliases ? (await voteAliases(objectname)).orientations : null;
  if (orientations && orientations.size > 1) {
    const votes = await prisma.webPrediction.findMany({
      where: { matchObjectId: { in: [...orientations.keys()] } },
      select: { userId: true, predictedWinner: true, matchObjectId: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const users = new Set<string>();
    let first = 0;
    let second = 0;
    for (const vote of votes) {
      if (users.has(vote.userId)) continue;
      users.add(vote.userId);
      const choice = orientVote(vote.predictedWinner, orientations.get(vote.matchObjectId));
      if (choice === 1) first++;
      if (choice === 2) second++;
    }
    return voteShares(first, second);
  }
  const votes = await prisma.webPrediction.groupBy({
    by: ["predictedWinner"], where: { matchObjectId: match.objectname }, _count: true,
  });
  return voteShares(votes.find((vote) => vote.predictedWinner === 1)?._count ?? 0,
    votes.find((vote) => vote.predictedWinner === 2)?._count ?? 0);
}
