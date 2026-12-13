<script setup lang="ts">
import type { Api, PlayerProfile } from "~/api/esports";
import { dateLabel, entityPath, fixturePath, roleLabels, roleOptions } from "~/utils/esports";

const route = useRoute();
const filters = useEsportsFilters();
const id = computed(() => String(route.params.id));
const tabs = [{ value: "overview", label: "Aperçu" }, { value: "games", label: "Parties" },
  { value: "stats", label: "Statistiques" }, { value: "champions", label: "Champions" }, { value: "history", label: "Historique" }];
const active = computed(() => tabs.find((tab) => tab.value === filters.value("tab"))?.value ?? "overview");
const { data, pending, error, refresh } = await useEsports<Api<PlayerProfile>>(
  () => `/players/${encodeURIComponent(id.value)}`, () => filters.query(["season", "role", "patch", "from", "to"]));
const profile = computed(() => data.value?.data);
const player = computed(() => profile.value?.player);
const winTrend = computed(() => (profile.value?.trend ?? []).map(({ label, rate, games }) => ({ label, value: rate, n: games })));
const championUsage = computed(() => (profile.value?.champions ?? []).slice(0, 5).map(({ label, games, wins, losses }) => ({
  label, value: games, detail: `${wins} V · ${losses} D`,
})));
const core = ["games", "winRate", "kda", "csMin"];
useSeoMeta({
  title: () => `${player.value?.name ?? "Joueur"} LoL : équipe, champions et stats | RiftData`,
  description: () => player.value
    ? `Découvrez le parcours de ${player.value.name} en League of Legends esport, ses champions les plus joués et ses statistiques en compétition.`
    : "Retrouvez les joueurs professionnels de League of Legends sur RiftData.",
});
</script>

<template>
  <div class="esports-page">
    <NuxtLink class="text-link" to="/joueurs">← Joueurs</NuxtLink>
    <DataState v-if="error" error message="Impossible de charger ce joueur." @retry="refresh()" />
    <DataState v-else-if="pending && !profile" loading message="Chargement du joueur…" />
    <template v-else-if="profile && player">
      <header class="page-heading player-heading">
        <span class="avatar font-display" aria-hidden="true">{{ player.name.slice(0, 2).toUpperCase() }}</span>
        <div>
          <p v-if="player.fullName && player.fullName !== player.name">{{ player.fullName }}</p>
          <h1>{{ player.name }}</h1>
          <p>
            {{ player.role ? roleLabels[player.role] : "Rôle à renseigner" }}
            <template v-if="player.teamKey && player.teamName"> · <NuxtLink class="text-link" :to="entityPath('team', player.teamKey)">{{ player.teamName }}</NuxtLink></template>
            <template v-if="player.rosterSource === 'lineup' && player.rosterDate"> · Composition observée le {{ dateLabel(player.rosterDate) }}</template>
          </p>
        </div>
        <NuxtLink class="btn compare" :to="{ path: '/joueurs/comparer', query: { first: player.key, season: profile.season ?? undefined, role: player.role ?? undefined } }">Comparer</NuxtLink>
      </header>
      <div class="filters">
        <QuerySelect label="Saison" all="Saison récente" :model-value="filters.value('season') ?? String(profile.season ?? '')"
          :options="profile.seasons.map((value) => ({ value: String(value), label: String(value) }))"
          @update:model-value="(value) => filters.set({ season: value, patch: undefined })" />
        <QuerySelect label="Rôle en partie" all="Tous les rôles" :model-value="filters.value('role')" :options="roleOptions"
          @update:model-value="(value) => filters.set({ role: value })" />
        <QuerySelect v-if="profile.stats.patches.length" label="Patch" all="Tous les patchs" :model-value="filters.value('patch')"
          :options="profile.stats.patches.map((value) => ({ value, label: value }))" @update:model-value="(value) => filters.set({ patch: value })" />
      </div>
      <nav class="tab-row" aria-label="Sections du joueur"><NuxtLink v-for="tab in tabs" :key="tab.value"
        :aria-current="active === tab.value ? 'true' : undefined" :to="filters.to({ tab: tab.value === 'overview' ? undefined : tab.value })">{{ tab.label }}</NuxtLink></nav>
      <template v-if="active === 'overview'">
        <MetricGrid :definitions="profile.stats.definitions.filter((item) => core.includes(item.id))" :metrics="profile.stats.metrics" />
        <div class="split-grid">
          <TrendBars title="Victoires par mois" :points="winTrend" sample-unit="partie" percentage />
          <section class="surface">
            <div class="section-heading"><h2>Champions les plus joués</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'champions' })">Pool complet →</NuxtLink></div>
            <ul v-if="profile.champions.length" class="inline-list champion-list"><li v-for="row in profile.champions.slice(0, 5)" :key="row.label">
              <strong>{{ row.label }}</strong><span class="caption">{{ row.games }} parties</span>
            </li></ul>
            <p v-else class="caption">Donnée indisponible.</p>
          </section>
        </div>
      </template>
      <section v-else-if="active === 'games'">
        <div class="section-heading"><h2>Parties récentes</h2></div>
        <div v-if="profile.recent.length" class="table-wrap" tabindex="0" aria-label="Parties récentes">
          <table class="data-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Compétition</th><th scope="col">Équipe</th><th scope="col">Rôle</th><th scope="col">Champion</th><th scope="col">Patch</th><th scope="col">Résultat</th><th scope="col">K / D / A</th></tr></thead>
            <tbody><tr v-for="game in profile.recent" :key="`${game.matchId}-${game.number}`">
              <td>{{ game.date ? dateLabel(game.date) : "—" }}</td>
              <td><NuxtLink :to="fixturePath(game.matchId)">{{ game.tournament ?? "Série" }} · Partie {{ game.number }}</NuxtLink></td>
              <td><NuxtLink :to="entityPath('team', game.teamKey)">{{ game.teamName }}</NuxtLink></td>
              <td>{{ game.role ? roleLabels[game.role] : "—" }}</td><td>{{ game.champion ?? "—" }}</td><td>{{ game.patch ?? "—" }}</td>
              <td>{{ game.won ? "Victoire" : "Défaite" }}</td><td class="font-mono">{{ [game.kills, game.deaths, game.assists].map((value) => value ?? "—").join(" / ") }}</td>
            </tr></tbody>
          </table>
        </div>
        <DataState v-else message="Aucune participation par partie dans ce périmètre." />
      </section>
      <template v-else-if="active === 'stats'">
        <div class="split-grid">
          <TrendBars title="Victoires par mois" :points="winTrend" sample-unit="partie" percentage />
          <StatBars title="Champions les plus joués" caption="Nombre de parties par champion" :points="championUsage" />
        </div>
        <MetricGrid :definitions="profile.stats.definitions" :metrics="profile.stats.metrics" />
        <section>
          <div class="section-heading"><h2>Répartitions</h2><span class="caption">Minimum {{ profile.splits.minimum }} parties par groupe</span></div>
          <div class="split-grid">
            <BreakdownTable label="Rôle" :rows="profile.splits.roles" :labels="roleLabels" />
            <BreakdownTable label="Côté" :rows="profile.splits.sides" :labels="{ blue: 'Bleu', red: 'Rouge' }" />
            <BreakdownTable label="Patch" :rows="profile.splits.patches" />
            <BreakdownTable label="Phase" :rows="profile.splits.phases" />
          </div>
        </section>
      </template>
      <PlayerChampionTable v-else-if="active === 'champions'" :rows="profile.champions" />
      <section v-else-if="active === 'history'">
        <div class="section-heading"><h2>Compositions historiques</h2><span class="caption">Séries avec joueur renseigné</span></div>
        <div v-if="profile.history.length" class="table-wrap" tabindex="0" aria-label="Compositions historiques">
          <table class="data-table">
            <thead><tr><th scope="col">Saison</th><th scope="col">Équipe</th><th scope="col">Rôle</th><th scope="col">Séries</th></tr></thead>
            <tbody><tr v-for="item in profile.history" :key="`${item.season}-${item.teamKey}-${item.role}`"><td>{{ item.season ?? "—" }}</td>
              <td><NuxtLink :to="entityPath('team', item.teamKey)">{{ item.teamName }}</NuxtLink></td><td>{{ item.role ? roleLabels[item.role] : "—" }}</td><td>{{ item.series }}</td></tr></tbody>
          </table>
        </div>
        <DataState v-else message="Aucune composition historique renseignée." />
      </section>
    </template>
  </div>
</template>

<style scoped>
.player-heading { display: flex; gap: 13px; align-items: center; flex-wrap: wrap; }
.player-heading .compare { margin-left: auto; }
.avatar { width: 62px; height: 62px; display: grid; place-items: center; background: var(--bg-surface-raised); border: 1px solid var(--border-strong); color: var(--accent-strong); border-radius: 10px; font-size: 1.4rem; }
.champion-list li { display: flex; justify-content: space-between; gap: 8px; }
</style>
