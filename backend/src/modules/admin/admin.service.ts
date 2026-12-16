import { Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import { adminMembershipSelect, userIdentity, userIdentitySelect } from "../../lib/user";

const pageSize = 12;
const dayMs = 86_400_000;

type AccountAction = { type: "change-role"; role: UserRole } | { type: "revoke-sessions" };

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode });
}

function activeSessions(now: Date) {
  return { revokedAt: null, expiresAt: { gt: now } };
}

export async function getOverview(days: number) {
  const now = new Date();
  const firstDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * dayMs);
  const [accounts, administrators, connectedAccounts, predictions, favorites, events] = await prisma.$transaction([
    prisma.user.count(),
    prisma.adminMembership.count(),
    prisma.user.count({ where: { sessions: { some: activeSessions(now) } } }),
    prisma.webPrediction.count(),
    prisma.favorite.count(),
    prisma.$queryRaw<{ day: string; kind: "registrations" | "predictions" | "favorites"; count: number }[]>`
      WITH bounds AS (
        SELECT ${firstDay.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS start_utc,
               ${now.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS end_utc
      )
      SELECT to_char(event_at, 'YYYY-MM-DD') AS day, kind, COUNT(*)::int AS count
      FROM (
        SELECT created_at AS event_at, 'registrations' AS kind FROM web_users, bounds WHERE created_at BETWEEN start_utc AND end_utc
        UNION ALL
        SELECT created_at, 'predictions' FROM web_predictions, bounds WHERE created_at BETWEEN start_utc AND end_utc
        UNION ALL
        SELECT created_at, 'favorites' FROM web_favorites, bounds WHERE created_at BETWEEN start_utc AND end_utc
      ) AS activity
      GROUP BY 1, 2
    `,
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  const activity = Array.from({ length: days }, (_, index) => ({
    day: new Date(firstDay.getTime() + index * dayMs).toISOString().slice(0, 10),
    registrations: 0,
    predictions: 0,
    favorites: 0,
  }));
  const byDay = new Map(activity.map((entry) => [entry.day, entry]));
  for (const { day, kind, count } of events) {
    const entry = byDay.get(day);
    if (entry) entry[kind] = count;
  }

  return { accounts, administrators, connectedAccounts, predictions, favorites, activity, asOf: now };
}

export async function listAccounts(query: { q: string; role?: UserRole; page: number }) {
  const term = query.q.replace(/[\\%_]/g, "\\$&");
  const contains = { contains: term, mode: "insensitive" } as const;
  const where: Prisma.UserWhereInput = {
    adminMembership: query.role === "ADMIN" ? { isNot: null } : query.role === "MEMBER" ? { is: null } : undefined,
    OR: term ? [{ username: contains }, { email: contains }] : undefined,
  };
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const total = await tx.user.count({ where });
    const page = Math.min(query.page, Math.max(1, Math.ceil(total / pageSize)));
    const items = await tx.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        ...userIdentitySelect,
        _count: { select: { sessions: { where: activeSessions(now) }, predictions: true, favorites: true } },
      },
    });
    return { items: items.map(({ _count, ...account }) => ({ ...userIdentity(account), _count })), total, page, pageSize };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function listAudit(pageRequested: number) {
  return prisma.$transaction(async (tx) => {
    const total = await tx.adminAuditLog.count();
    const page = Math.min(pageRequested, Math.max(1, Math.ceil(total / pageSize)));
    const items = await tx.adminAuditLog.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, action: true, actorName: true, targetName: true, previousRole: true,
        newRole: true, revokedSessions: true, createdAt: true,
      },
    });
    return { items, total, page, pageSize };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

async function lockAdminChanges(tx: Prisma.TransactionClient) {
  // Shared by bootstrap and API mutations so permission checks see the last committed role change.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('riftdata.admin.access'))`;
}

async function revokeSessions(tx: Prisma.TransactionClient, userId: string) {
  const now = new Date();
  const result = await tx.session.updateMany({ where: { userId, ...activeSessions(now) }, data: { revokedAt: now } });
  return result.count;
}

async function changeRole(
  tx: Prisma.TransactionClient,
  target: { id: string; username: string; role: UserRole },
  role: UserRole,
  actor: { id: string; username: string } | null,
) {
  if (role === "ADMIN") await tx.adminMembership.create({ data: { userId: target.id } });
  else await tx.adminMembership.delete({ where: { userId: target.id } });
  const revokedSessions = await revokeSessions(tx, target.id);
  await tx.adminAuditLog.create({ data: {
    action: "ROLE_CHANGED", actorId: actor?.id, actorName: actor?.username, targetId: target.id,
    targetName: target.username, previousRole: target.role, newRole: role, revokedSessions,
  } });
  return { revokedSessions };
}

export async function bootstrapAdmin(email: string) {
  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    if (await tx.adminMembership.findFirst({ select: { userId: true } })) {
      throw httpError(409, "Un administrateur existe déjà. Utilisez l’espace d’administration pour gérer les rôles.");
    }
    const target = await tx.user.findUnique({ where: { email }, select: userIdentitySelect });
    if (!target) throw httpError(404, "Créez d’abord le compte à promouvoir ou vérifiez son adresse e-mail.");
    await changeRole(tx, userIdentity(target), "ADMIN", null);
    return target.username;
  });
}

export async function applyAccountAction(actorId: string, sessionId: string, targetId: string, password: string, action: AccountAction) {
  if (actorId === targetId) throw httpError(409, "Cette action ne peut pas être appliquée à votre propre compte.");

  // Verify bcrypt outside the lock. The transaction verifies the same hash and a live admin session again.
  const credentials = await prisma.user.findUnique({ where: { id: actorId }, select: { passwordHash: true } });
  if (!credentials || !(await bcrypt.compare(password, credentials.passwordHash))) {
    throw httpError(422, "Mot de passe incorrect.");
  }

  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const session = await tx.session.findFirst({
      where: { sid: sessionId, userId: actorId, ...activeSessions(new Date()) },
      select: { user: { select: { id: true, username: true, adminMembership: adminMembershipSelect, passwordHash: true } } },
    });
    if (!session || session.user.passwordHash !== credentials.passwordHash) {
      throw httpError(401, "Session expirée. Reconnectez-vous.");
    }
    const actor = session.user;
    if (!actor.adminMembership) throw httpError(403, "Accès réservé à l’administration.");
    const account = await tx.user.findUnique({ where: { id: targetId }, select: userIdentitySelect });
    if (!account) throw httpError(404, "Compte introuvable.");
    const target = userIdentity(account);

    if (action.type === "change-role") {
      if (target.role === action.role) throw httpError(409, "Ce compte possède déjà ce rôle.");
      return changeRole(tx, target, action.role, actor);
    }

    const revokedSessions = await revokeSessions(tx, target.id);
    if (revokedSessions) {
      await tx.adminAuditLog.create({ data: {
        action: "SESSIONS_REVOKED", actorId: actor.id, actorName: actor.username, targetId: target.id,
        targetName: target.username, revokedSessions,
      } });
    }
    return { revokedSessions };
  });
}
