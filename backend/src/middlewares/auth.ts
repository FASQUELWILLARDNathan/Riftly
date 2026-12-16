import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { userIdentitySelect } from "../lib/user";

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  user?: Prisma.UserGetPayload<{ select: typeof userIdentitySelect }>;
}

function getCookie(req: Request, name: string): string | undefined {
  return req.headers.cookie?.split(";").map((part) => part.trim()).map((part) => {
    const separator = part.indexOf("=");
    return separator < 0 ? null : [part.slice(0, separator), part.slice(separator + 1)] as const;
  }).find((entry) => entry?.[0] === name)?.[1];
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const cookieToken = getCookie(req, env.sessionCookieName);
  if (!cookieToken) {
    return res.status(401).json({ error: "Authentification requise" });
  }

  let payload;
  try {
    payload = jwt.verify(decodeURIComponent(cookieToken), env.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ error: "Token invalide ou expiré" });
  }
  if (
    typeof payload !== "object" || payload === null ||
    typeof payload.sub !== "string" || !payload.sub ||
    typeof payload.sid !== "string" || !/^[a-f0-9]{64}$/.test(payload.sid) ||
    typeof payload.exp !== "number"
  ) {
    return res.status(401).json({ error: "Token invalide ou expiré" });
  }

  try {
    const session = await prisma.session.findUnique({
      where: { sid: payload.sid },
      include: { user: { select: userIdentitySelect } },
    });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
      return res.status(401).json({ error: "Token invalide ou expiré" });
    }
    req.userId = payload.sub;
    req.sessionId = payload.sid;
    req.user = session.user;
  } catch (error) {
    return next(error);
  }
  next();
}
