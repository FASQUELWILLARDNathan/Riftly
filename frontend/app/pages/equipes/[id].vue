<script setup lang="ts">
import { api } from "~/api/client";
import type { Api, TeamProfile } from "~/api/esports";
import { dateLabel, entityPath, fixturePath, roleLabels } from "~/utils/esports";

const route = useRoute();
const filters = useEsportsFilters();
const id = computed(() => String(route.params.id));
const tabs = [{ value: "overview", label: "Aperçu" }, { value: "history", label: "Matchs" },
  { value: "stats", label: "Statistiques" }, { value: "champions", label: "Champions" }];
const active = computed(() => tabs.find((tab) => tab.value === filters.value("tab"))?.value ?? "overview");
const { data, pending, error, refresh } = await useEsports<Api<TeamProfile>>(
  () => `/teams/${encodeURIComponent(id.value)}`, () => filters.query(["season", "patch", "from", "to"]));
const profile = computed(() => data.value?.data);
const team = computed(() => profile.value?.team);
const objectives = [
  { id: "dragonControl", label: "Dragons" },
  { id: "heraldControl", label: "Hérauts" },
  { id: "baronControl", label: "Barons" },
];
const sides = [{ id: "blue", label: "Côté bleu" }, { id: "red", label: "Côté rouge" }];
function chartPoints(measures: { id: string; label: string }[]) {
  return measures.map(({ id, label }) => {
    const metric = profile.value?.stats.metrics[id];
    return { label, value: metric?.value ?? null, detail: metric?.value == null ? undefined : `n=${metric.n}` };
  });
}
const auth = useAuthStore();
const favorite = ref(false);
const changing = ref(false);
const favoriteMessage = ref("");
const initialDefinitions = ["series", "seriesWinRate", "games", "elo"];
const resultLabels = { win: "Victoire", loss: "Défaite", draw: "Nul" };

watch([() => auth.user?.id, () => team.value?.pageid], async ([userId, teamId], _old, cleanup) => {
  favorite.value = false;
  favoriteMessage.value = "";
  if (!userId || !teamId) return;
  let current = true;
  cleanup(() => { current = false; });
  try {
    const { data } = await api.users.me();
    if (current) favorite.value = data.favoriteTeams.some((item: { pageid: number }) => item.pageid === teamId);
  } catch {
    if (current) favoriteMessage.value = "Impossible de charger le favori.";
  }
}, { immediate: import.meta.client });

async function toggleFavorite() {
  const teamId = team.value?.pageid;
  if (!teamId || changing.value) return;
  changing.value = true;
  try {
    if (favorite.value) await api.users.removeFavorite(teamId);
    else await api.users.addFavorite(teamId);
    if (team.value?.pageid === teamId) { favorite.value = !favorite.value; favoriteMessage.value = favorite.value ? "Équipe ajoutée aux favoris." : "Équipe retirée des favoris."; }
  } catch {
    favoriteMessage.value = "Impossible de modifier les favoris.";
  } finally {
    changing.value = false;
  }
}

useSeoMeta({
  title: () => `${team.value?.name ?? "Équipe"} LoL : effectif, résultats et stats | RiftData`,
  description: () => team.value
    ? `Suivez ${team.value.name} en League of Legends esport : effectif, calendrier des matchs, résultats et statistiques par saison.`
    : "Retrouvez les équipes professionnelles de League of Legends sur RiftData.",
});
</script>

<template>
  <div class="esports-page">
    <NuxtLink class="text-link" to="/equipes">← Équipes</NuxtLink>
    <DataState v-if="error" error message="Impossible de charger cette équipe." @retry="refresh()" />
    <DataState v-else-if="pending && !profile" loading message="Chargement de l’équipe…" />
    <template v-else-if="profile && team">
      <header class="page-heading entity-heading">
        <TeamLogo v-bind="team" :size="67" />
        <div><p>{{ team.league?.toUpperCase() ?? team.region ?? "League of Legends" }}</p><h1>{{ team.name }}</h1></div>
        <div class="entity-actions">
          <NuxtLink class="btn" :to="{ path: '/equipes/comparer', query: { first: team.key, season: profile.season ?? undefined } }">Comparer</NuxtLink>
          <button v-if="auth.isAuthenticated && team.pageid" class="btn" type="button" :aria-pressed="favorite" :disabled="changing" @click="toggleFavorite">
            {{ favorite ? "★ Favori" : "☆ Ajouter aux favoris" }}
          </button>
        </div>
      </header>
      <p v-if="favoriteMessage" role="status" class="caption no-margin">{{ favoriteMessage }}</p>
      <div class="filters">
        <QuerySelect label="Saison" all="Saison récente" :model-value="filters.value('season') ?? String(profile.season ?? '')"
          :options="profile.seasons.map(({ label }) => ({ value: label, label }))"
          @update:model-value="(value) => filters.set({ season: value, patch: undefined, from: undefined, to: undefined })" />
        <QuerySelect v-if="(active === 'stats' || active === 'champions') && profile.stats.patches.length" label="Patch" all="Tous les patchs"
          :model-value="filters.value('patch')" :options="profile.stats.patches.map((value) => ({ value, label: value }))"
          @update:model-value="(value) => filters.set({ patch: value })" />
      </div>
      <nav class="tab-row" aria-label="Sections de l’équipe">
        <NuxtLink v-for="tab in tabs" :key="tab.value" :aria-current="active === tab.value ? 'true' : undefined"
          :to="filters.to({ tab: tab.value === 'overview' ? undefined : tab.value })">{{ tab.label }}</NuxtLink>
      </nav>
      <template v-if="active === 'overview'">
        <MetricGrid :definitions="profile.stats.definitions.filter((item) => initialDefinitions.includes(item.id))" :metrics="profile.stats.metrics" />
        <div class="split-grid">
          <section class="surface">
            <h2>Effectif</h2>
            <p v-if="profile.roster.source === 'lineup'" class="caption">Dernière composition observée<template v-if="profile.roster.date"> · {{ dateLabel(profile.roster.date) }}</template></p>
            <p v-else-if="profile.roster.source === 'directory'" class="caption">Effectif renseigné dans l’annuaire</p>
            <ul v-if="profile.roster.players.length" class="inline-list roster">
              <li v-for="player in profile.roster.players" :key="player.key"><NuxtLink :to="entityPath('player', player.key)">{{ player.name }}</NuxtLink>
                <span class="caption">{{ player.role ? roleLabels[player.role] : "Rôle à renseigner" }}</span></li>
            </ul>
            <p v-else class="caption">Aucun effectif renseigné.</p>
          </section>
          <section class="surface">
            <h2>Forme récente</h2>
            <ol v-if="profile.form.length" class="form-sequence">
              <li v-for="item in [...profile.form].reverse()" :key="item.match.id">
                <NuxtLink :to="fixturePath(item.match.id)" :class="item.result"
                  :title="`${resultLabels[item.result]} · ${item.match.opponents.map((team) => team.name).join(' – ')}`"
                  :aria-label="`${resultLabels[item.result]} · ${item.match.opponents.map((team) => team.name).join(' – ')}`">{{ item.result === "win" ? "V" : item.result === "loss" ? "D" : "N" }}</NuxtLink>
              </li>
            </ol>
            <p v-else class="caption">Aucun résultat daté.</p>
          </section>
        </div>
        <div class="split-grid">
          <section><div class="section-heading"><h2>Dernier match</h2></div>
            <MatchCard v-if="profile.latest" :match="profile.latest" /><DataState v-else message="Aucun match terminé avec une date." /></section>
          <section><div class="section-heading"><h2>Prochain match</h2></div>
            <MatchCard v-if="profile.upcoming" :match="profile.upcoming" /><DataState v-else message="Aucun match annoncé." /></section>
        </div>
        <div class="split-grid">
          <TrendBars title="Évolution Elo" :points="profile.elo" sample-unit="série" />
          <TrendBars title="Victoires en série par saison" :points="[...profile.seasons].reverse().map((entry) => ({ label: entry.label, value: entry.rate, n: entry.games }))" sample-unit="série" percentage />
        </div>
      </template>
      <template v-else-if="active === 'history'">
        <div class="section-heading no-margin"><h2>Historique</h2><NuxtLink class="text-link" :to="{ path: '/matchs', query: { team: team.key, season: profile.season ?? undefined, status: 'all' } }">Calendrier complet →</NuxtLink></div>
        <div v-if="profile.history.length" class="fixture-list"><MatchCard v-for="match in profile.history" :key="match.id" :match="match" /></div>
        <DataState v-else message="Aucun match pour cette sélection." />
        <BreakdownTable label="Saison" unit="Séries" :rows="profile.seasons" />
      </template>
      <template v-else-if="active === 'stats'">
        <div class="split-grid">
          <TrendBars v-if="!filters.value('patch')" title="Évolution Elo" :points="profile.elo" sample-unit="série" caption="Toutes compétitions, jusqu’à la fin de la période sélectionnée." />
          <StatBars v-else title="Victoires par côté" :points="chartPoints(sides)" unit="percent" />
          <StatBars title="Contrôle des objectifs" caption="Part des objectifs pris parmi les parties renseignées." :points="chartPoints(objectives)" unit="percent" />
        </div>
        <MetricGrid :definitions="profile.stats.definitions" :metrics="profile.stats.metrics" />
      </template>
      <BreakdownTable v-else-if="active === 'champions'" label="Champion" :rows="profile.champions" />
    </template>
  </div>
</template>

<style scoped>
.entity-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
.entity-actions { margin-left: auto; display: flex; flex-wrap: wrap; gap: 6px; }
.roster li { display: flex; justify-content: space-between; gap: 10px; }
.form-sequence { display: flex; flex-wrap: wrap; margin: 0; padding: 0; gap: 5px; list-style: none; }
.form-sequence a { width: 31px; height: 31px; display: grid; place-items: center; font: 700 .8rem var(--font-mono); border-radius: 5px; border: 1px solid var(--border-strong); }
.form-sequence .win { color: var(--accent-strong); }
.form-sequence .loss { color: var(--text-secondary); }
</style>
