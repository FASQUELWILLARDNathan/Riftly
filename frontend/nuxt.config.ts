import process from "node:process";
import { siteOrigin } from "./shared/utils/seo";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

export default defineNuxtConfig({
  compatibilityDate: "2026-09-10",
  devtools: { enabled: true },
  modules: ["@pinia/nuxt", "@nuxtjs/sitemap"],
  vite: {
    resolve: { dedupe: ["pinia"] },
    ssr: { noExternal: ["pinia"] },
  },
  site: {
    url: siteOrigin,
    name: "RiftData",
    defaultLocale: "fr",
  },
  sitemap: {
    exclude: ["/connexion", "/profil", "/profil/**"],
    sources: ["/api/_sitemap/urls"],
    experimentalCompression: true,
  },
  routeRules: {
    // Keep the search origin consistent with the sitemap during the domain migration.
    "/**": { site: { url: siteOrigin } },
    "/connexion": { headers: { "X-Robots-Tag": "noindex" } },
    "/profil": { headers: { "X-Robots-Tag": "noindex" } },
    "/profil/**": { headers: { "X-Robots-Tag": "noindex" } },
  },
  css: ["~/styles/tokens.css", "~/styles/esports.css"],
  runtimeConfig: {
    public: {
      apiBase: required("NUXT_PUBLIC_API_BASE"),
      wsMatchesUrl: "",
    },
  },
});
