import { Response, NextFunction, Request } from "express";
import { AuthenticatedRequest } from "../../middlewares/auth";
import * as predictionsService from "./predictions.service";
import { prisma } from "../../lib/prisma";
import { z } from "zod";

const matchIdSchema = z.string().trim().min(1).max(255);
const voteSchema = z.object({
  matchId: matchIdSchema,
  predictedWinner: z.coerce.number().int().refine((value) => value === 1 || value === 2),
}).strict();

export async function getPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = matchIdSchema.parse(req.params.matchId);
    const [result, userVotes] = await Promise.all([
      predictionsService.predictMatch(id), predictionsService.getUserVoteBreakdown(id),
    ]);
    if (!result) return res.status(404).json({ error: "Impossible de générer une prédiction pour ce match" });
    res.json({ data: { ...result, userVotes } });
  } catch (err) {
    next(err);
  }
}

export async function getCommunityVotes(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await predictionsService.getUserVoteBreakdown(matchIdSchema.parse(req.params.matchId), true);
    if (!data) return res.status(404).json({ error: "Match introuvable" });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

export async function getVote(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { orientations } = await predictionsService.voteAliases(matchIdSchema.parse(req.params.matchId));
    const vote = await predictionsService.previousVote(req.userId!, orientations);
    res.json({ data: vote ? { predictedWinner: predictionsService.orientVote(vote.predictedWinner, orientations.get(vote.matchObjectId)) } : null });
  } catch (err) {
    next(err);
  }
}

export async function postVote(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { matchId, predictedWinner } = voteSchema.parse(req.body);
    const { canonicalId, orientations } = await predictionsService.voteAliases(matchId);
    const existing = orientations.size > 1 ? await predictionsService.previousVote(req.userId!, orientations) : null;
    const matchObjectId = existing?.matchObjectId ?? canonicalId;
    const storedWinner = predictionsService.orientVote(predictedWinner, orientations.get(matchObjectId));
    const vote = await prisma.webPrediction.upsert({
      where: { userId_matchObjectId: { userId: req.userId!, matchObjectId } },
      create: { userId: req.userId!, matchObjectId, predictedWinner: storedWinner },
      update: { predictedWinner: storedWinner },
    });
    res.status(201).json({ data: { ...vote, matchObjectId: matchId, predictedWinner } });
  } catch (err) {
    next(err);
  }
}
