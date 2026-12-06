import { defineStore } from "pinia";

export const useThemeStore = defineStore("theme", {
  state: () => ({
    theme: "dark" as "dark" | "light",
  }),
  actions: {
    restore() {
      if (!import.meta.client) return;
      this.theme = localStorage.getItem("theme") === "light" ? "light" : "dark";
      this.apply();
    },
    toggle() {
      this.theme = this.theme === "dark" ? "light" : "dark";
      this.apply();
    },
    apply() {
      if (!import.meta.client) return;
      document.documentElement.setAttribute("data-theme", this.theme);
      localStorage.setItem("theme", this.theme);
    },
  },
});
