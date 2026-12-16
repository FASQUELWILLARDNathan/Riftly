import { NextFunction, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { AuthenticatedRequest, requireAuth } from "../../middlewares/auth";
import { applyAccountAction, getOverview, listAccounts, listAudit } from "./admin.service";

const router = Router();
const role = z.enum(["MEMBER", "ADMIN"]);
const page = z.string().regex(/^[1-9]\d{0,5}$/).transform(Number).optional().default("1");
const overviewQuery = z.object({ days: z.enum(["7", "30", "90"]).default("30").transform(Number) }).strict();
const auditQuery = z.object({ page }).strict();
const accountsQuery = z.object({ page, q: z.string().trim().max(120).default(""), role: role.optional() }).strict();
const password = z.string().min(1);
const actionBody = z.discriminatedUnion("type", [
  z.object({ type: z.literal("change-role"), role, password }).strict(),
  z.object({ type: z.literal("revoke-sessions"), password }).strict(),
]);

const actionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req: AuthenticatedRequest) => req.userId!,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Trop de tentatives. Réessayez dans quelques minutes." },
});

router.use(requireAuth, (req: AuthenticatedRequest, res, next) => {
  if (req.user?.role !== "ADMIN") return res.status(403).json({ error: "Accès réservé à l’administration." });
  next();
});

function respond(handler: (req: AuthenticatedRequest) => Promise<unknown>) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await handler(req) });
    } catch (error) {
      next(error);
    }
  };
}

router.get("/overview", respond((req) => getOverview(overviewQuery.parse(req.query).days)));
router.get("/users", respond((req) => listAccounts(accountsQuery.parse(req.query))));
router.get("/audit", respond((req) => listAudit(auditQuery.parse(req.query).page)));
router.post("/users/:userId/actions", actionLimiter, respond((req) => {
  const targetId = z.string().min(1).max(128).parse(req.params.userId);
  const { password, ...action } = actionBody.parse(req.body);
  return applyAccountAction(req.userId!, req.sessionId!, targetId, password, action);
}));

export default router;
