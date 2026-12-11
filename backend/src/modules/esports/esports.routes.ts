import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { esportsMatch, homeDashboard, leagueDirectory, listCalendar } from "./calendar.service";
import { catalogue } from "./esports.repository";
import { comparison, leaderboard, leagueHub, playerDirectory, playerPerformance, playerProfile, searchDirectory, teamDirectory, teamProfile } from "./directory.service";
import { forecastingBoard, forecastHistory, publishedPrediction } from "./forecast.service";

const router = Router();
const code = z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/);
const key = z.string().trim().min(1).max(255);
const role = z.enum(["top", "jungle", "mid", "bot", "support"]);
const day = z.string().date();
const scope = z.object({
  league: code.optional(), season: z.coerce.number().int().min(2010).max(2100).optional(),
  split: code.optional(), phase: code.optional(), from: day.optional(), to: day.optional(),
});
const range = (value: { from?: string; to?: string }) => !value.from || !value.to || value.from <= value.to;
const paging = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const directory = paging.extend({ league: code.optional(), team: key.optional(), key: key.optional(), role: role.optional(), q: z.string().trim().max(100).optional() }).strict();
const profile = scope.extend({ role: role.optional(), patch: key.optional() }).strict().refine(range, "Période invalide");
const shared = scope.merge(paging).strict().refine(range, "Période invalide");
const statsScope = scope.extend({
  role: role.optional(), patch: key.optional(), min: z.coerce.number().int().min(0).max(100_000).default(1),
  q: z.string().trim().max(100).optional(),
});
const stats = statsScope.merge(paging).extend({
  type: z.enum(["players", "teams"]).default("players"), sort: key.optional(),
  direction: z.enum(["asc", "desc"]).default("desc"),
}).strict().refine(range, "Période invalide");
const performance = statsScope.extend({ league: code }).strict().refine(range, "Période invalide");
const calendar = scope.merge(paging).extend({
  team: key.optional(), status: z.enum(["all", "upcoming", "live", "finished", "postponed", "cancelled", "unconfirmed"]).default("upcoming"),
}).strict().refine(range, "Période invalide");
const compare = scope.extend({ type: z.enum(["players", "teams"]), first: key, second: key, role: role.optional(), patch: key.optional() })
  .strict().refine(range, "Période invalide").refine((value) => value.first !== value.second, "Choisissez deux entrées différentes.");

function send(work: (request: Request) => Promise<unknown>, envelope = true) {
  return async (request: Request, response: Response, next: (error?: unknown) => void) => {
    try {
      const result = await work(request);
      if (result === null) return response.status(404).json({ error: "Donnée introuvable" });
      return response.json(envelope ? { data: result } : result);
    } catch (error) {
      next(error);
    }
  };
}

router.get("/home", send(() => homeDashboard()));
router.get("/calendar", send((req) => listCalendar(calendar.parse(req.query)), false));
router.get("/matches/:id", send((req) => esportsMatch(key.parse(req.params.id))));
router.get("/leagues", send(async () => leagueDirectory(await catalogue())));
router.get("/leagues/:code", send((req) => leagueHub(code.parse(req.params.code), scope.strict().refine(range, "Période invalide").parse(req.query))));
router.get("/teams", send((req) => teamDirectory(directory.parse(req.query)), false));
router.get("/teams/:key", send((req) => teamProfile(key.parse(req.params.key), profile.parse(req.query))));
router.get("/players", send((req) => playerDirectory(directory.parse(req.query)), false));
router.get("/players/:key", send((req) => playerProfile(key.parse(req.params.key), profile.parse(req.query))));
router.get("/search", send((req) => searchDirectory(z.string().trim().min(2).max(100).parse(req.query.q))));
router.get("/compare", send((req) => {
  const { type, first, second, ...scope } = compare.parse(req.query);
  return comparison(type, first, second, scope);
}));
router.get("/stats", send((req) => leaderboard(stats.parse(req.query)), false));
router.get("/stats/player-performance", send((req) => playerPerformance(performance.parse(req.query))));
router.get("/forecasts", send((req) => {
  const { page, limit, ...scope } = shared.parse(req.query);
  return forecastingBoard(scope, page, limit);
}, false));
router.get("/forecasts/history", send((req) => {
  const { page, limit, ...scope } = shared.parse(req.query);
  return forecastHistory(scope, page, limit);
}, false));
router.get("/forecasts/:id", send((req) => publishedPrediction(key.parse(req.params.id))));

export default router;
