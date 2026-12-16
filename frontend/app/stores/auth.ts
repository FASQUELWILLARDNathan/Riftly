import { defineStore } from "pinia";
import { api, type SessionUser } from "@/api/client";

export const useAuthStore = defineStore("auth", {
  state: () => ({
    user: null as SessionUser | null,
    checkedSession: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user),
    isAdmin: (state) => state.user?.role === "ADMIN",
  },
  actions: {
    async login(email: string, password: string) {
      const { data } = await api.auth.login(email, password);
      this.setUser(data.user);
    },
    async register(email: string, username: string, password: string) {
      const { data } = await api.auth.register(email, username, password);
      this.setUser(data.user);
    },
    async logout() {
      await api.auth.logout();
      this.setUser(null);
    },
    setUser(user: SessionUser | null) {
      this.user = user;
      this.checkedSession = true;
    },
    /** Vérifie si un cookie de session valide existe déjà (ex: après un refresh de page). */
    async checkSession() {
      if (this.checkedSession) return;
      try {
        const { data } = await api.auth.session();
        if (!this.checkedSession) this.setUser(data);
      } catch {
        if (!this.checkedSession) this.setUser(null);
      }
    },
  },
});
