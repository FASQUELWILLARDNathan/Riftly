import { request, type SessionUser, type UserRole } from "./client";

export interface ActivityDay {
  day: string;
  registrations: number;
  predictions: number;
  favorites: number;
}

export interface AdminOverview {
  accounts: number;
  administrators: number;
  connectedAccounts: number;
  predictions: number;
  favorites: number;
  activity: ActivityDay[];
  asOf: string;
}

export interface AdminAccount extends SessionUser {
  _count: { sessions: number; predictions: number; favorites: number };
}

export interface AuditEntry {
  id: string;
  action: "ROLE_CHANGED" | "SESSIONS_REVOKED";
  actorName: string | null;
  targetName: string;
  previousRole: UserRole | null;
  newRole: UserRole | null;
  revokedSessions: number;
  createdAt: string;
}

export interface AdminPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export type AdminAction = { type: "change-role"; role: UserRole } | { type: "revoke-sessions" };
export type AdminPeriod = 7 | 30 | 90;

export const roleLabel = { MEMBER: "Membre", ADMIN: "Administrateur" } satisfies Record<UserRole, string>;

export const adminApi = {
  overview: (days: AdminPeriod) => request<{ data: AdminOverview }>(`/admin/overview?days=${days}`),
  accounts: (page: number, q: string, role: UserRole | "") => {
    const query = new URLSearchParams({ page: String(page), q });
    if (role) query.set("role", role);
    return request<{ data: AdminPage<AdminAccount> }>(`/admin/users?${query}`);
  },
  audit: (page: number) => request<{ data: AdminPage<AuditEntry> }>(`/admin/audit?page=${page}`),
  applyAction: (id: string, action: AdminAction, password: string) =>
    request<{ data: { revokedSessions: number } }>(`/admin/users/${encodeURIComponent(id)}/actions`, {
      method: "POST",
      body: JSON.stringify({ ...action, password }),
    }),
};
