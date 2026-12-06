<script setup lang="ts">
import { useAuthStore } from "@/stores/auth";

const links = [
  { label: "Accueil", to: "/" }, { label: "Matchs", to: "/matchs" }, { label: "Ligues", to: "/ligues" },
  { label: "Équipes", to: "/equipes" }, { label: "Joueurs", to: "/joueurs" },
  { label: "Statistiques", to: "/statistiques" }, { label: "Prédictions", to: "/predictions" },
];
const auth = useAuthStore();
const route = useRoute();
const menu = ref<HTMLDetailsElement>();
watch(() => route.path, () => { if (menu.value) menu.value.open = false; });
function active(path: string) {
  return path === "/" ? route.path === "/" : route.path === path || route.path.startsWith(`${path}/`);
}
</script>

<template>
  <div class="shell">
    <a class="skip" href="#main-content">Aller au contenu</a>
    <header class="header">
      <div class="header-inner">
        <NuxtLink to="/" class="brand font-display" aria-label="RiftData, accueil">
          <RiftEmblem />
          <span class="wordmark">Rift<span>Data</span></span>
        </NuxtLink>
        <nav class="links" aria-label="Navigation principale">
          <NuxtLink v-for="item in links" :key="item.to" :to="item.to" :class="{ active: active(item.to) }">{{ item.label }}</NuxtLink>
        </nav>
        <div class="actions">
          <SiteSearch />
          <ThemeToggle />
          <NuxtLink v-if="!auth.isAuthenticated" to="/connexion" class="login-btn">Connexion</NuxtLink>
          <UserMenu v-else />
          <details ref="menu" class="mobile-menu">
            <summary class="btn">Menu</summary>
            <nav aria-label="Navigation principale mobile">
              <NuxtLink v-for="item in links" :key="item.to" :to="item.to" :class="{ active: active(item.to) }"
                @click="menu && (menu.open = false)">{{ item.label }}</NuxtLink>
            </nav>
          </details>
        </div>
      </div>
    </header>
    <main id="main-content" class="content" tabindex="-1"><slot /></main>
  </div>
</template>

<style scoped>
.shell { min-height: 100vh; display: flex; flex-direction: column; }
.skip { position: fixed; z-index: 20; top: 8px; left: 8px; transform: translateY(-140%); background: var(--bg-surface); padding: 9px 12px; }
.skip:focus { transform: none; }
.header { position: sticky; top: 0; z-index: 10; background: var(--bg-base); border-top: 2px solid var(--accent); border-bottom: 1px solid var(--border-strong); }
.header-inner { max-width: 1360px; margin: auto; min-height: 65px; padding: 0 30px; display: flex; align-items: center; gap: clamp(18px, 3vw, 44px); }
.brand { display: inline-flex; align-items: center; gap: 9px; white-space: nowrap; }
.wordmark { font-size: 2rem; line-height: .82; font-weight: 800; letter-spacing: .035em; text-transform: uppercase; }
.wordmark span { font-weight: 700; color: var(--accent-strong); }
.links { display: flex; align-self: stretch; gap: clamp(12px, 1.4vw, 22px); }
.links a { display: flex; align-items: center; border-bottom: 3px solid transparent; margin-bottom: -1px; color: var(--text-secondary); font-size: .81rem; font-weight: 600; }
.links a.active, .mobile-menu a.active { color: var(--text-primary); border-color: var(--accent); }
.links a:hover, .mobile-menu a:hover { color: var(--text-primary); }
.actions { margin-left: auto; display: flex; align-items: center; gap: 9px; }
.login-btn { color: var(--text-primary); font-size: .82rem; padding: 8px 6px; font-weight: 700; }
.login-btn:hover { color: var(--accent-strong); }
.content { flex: 1; width: 100%; max-width: 1360px; margin: 0 auto; padding: 30px 30px 60px; }
.mobile-menu { display: none; }
.mobile-menu summary { list-style: none; }
.mobile-menu summary::-webkit-details-marker { display: none; }
.mobile-menu nav { position: absolute; right: 16px; top: calc(100% + 4px); display: grid; width: min(220px, calc(100vw - 32px)); padding: 5px; background: var(--bg-surface); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); box-shadow: var(--shadow-card); }
.mobile-menu a { font-size: .86rem; padding: 10px 12px; border-left: 2px solid transparent; color: var(--text-secondary); }
@media (max-width: 1030px) { .links { display: none; } .mobile-menu { display: block; } }
@media (max-width: 640px) { .header-inner { min-height: 56px; gap: 7px; padding: 0 12px; } .actions { gap: 5px; } .content { padding: 20px 14px 38px; } .brand { gap: 6px; --emblem-size: 32px; } .wordmark { font-size: 1.53rem; } .login-btn { padding: 7px 2px; font-size: .72rem; } }
@media (max-width: 380px) {
  .header-inner { gap: 4px; padding-inline: 8px; }
  .brand { gap: 4px; --emblem-size: 25px; }
  .wordmark { font-size: 1.18rem; letter-spacing: .015em; }
  .actions { gap: 3px; }
  .login-btn { font-size: .68rem; }
  .mobile-menu summary { padding-inline: 7px; font-size: .75rem; }
}
</style>
