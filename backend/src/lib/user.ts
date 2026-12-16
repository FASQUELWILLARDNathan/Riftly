import { Prisma, UserRole } from "@prisma/client";

export const adminMembershipSelect = { select: { userId: true } } as const;
export const userIdentitySelect = { id: true, username: true, email: true, createdAt: true, adminMembership: adminMembershipSelect } as const;

type IdentityRecord = Prisma.UserGetPayload<{ select: typeof userIdentitySelect }>;
export type UserIdentity = Omit<IdentityRecord, "adminMembership"> & { role: UserRole };

export function userIdentity({ id, username, email, createdAt, adminMembership }: IdentityRecord): UserIdentity {
  return { id, username, email, createdAt, role: adminMembership ? "ADMIN" : "MEMBER" };
}
