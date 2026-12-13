<script setup lang="ts">
import type { Api, LeagueHub } from "~/api/esports";
import { dateLabel, entityPath } from "~/utils/esports";

const route = useRoute();
const filters = useEsportsFilters();
const code = computed(() => String(route.params.code));
const tabs = [
  { value: "overview", label: "Aperçu" }, { value: "calendar", label: "Calendrier" }, { value: "results", label: "Résultats" },
  { value: "standings", label: "Classement" }, { value: "teams", label: "Équipes" }, { value: "stats", label: "Stats" },
];
const active = computed(() => tabs.some((item) => item.value === filters.value("tab")) ? filters.value("tab") : "overview");
const { data, pending, error, refresh } = await useEsports<Api<LeagueHub>>(
  () => `/leagues/${encodeURIComponent(code.value)}`, () => filters.query(["season", "split", "phase"]),
);
const hub = computed(() => data.value?.data);
const brackets = computed(() => hub.value?.brackets ?? []);
const openBracket = computed(() => brackets.value.find((bracket) => bracket.phase === "playoffs")?.id ?? brackets.value[0]?.id);
const bracketContexts = computed(() => {
  const labels = new Map<string, LeagueHub["brackets"]>();
  const contexts = new Map<string, string>();
  for (const bracket of brackets.value) {
    const same = labels.get(bracket.label) ?? [];
    same.push(bracket);
    labels.set(bracket.label, same);
  }
  for (const same of labels.values()) {
    if (same.length < 2) continue;
    same.forEach((bracket, index) => {
      contexts.set(bracket.id, bracket.coverage === "list" && same.filter((item) => item.coverage === "list").length === 1
        ? "Matchs sans relations" : `Tableau ${index + 1}`);
    });
  }
  return contexts;
});
const showBrackets = computed(() => active.value === "overview" || active.value === "standings");
const hasLiveUpdates = computed(() => showBrackets.value && Boolean(hub.value?.next.length
  || brackets.value.some((bracket) => bracket.matches.some((match) => match.state === "live" || match.state === "upcoming"))));
useMatchUpdates(refresh, hasLiveUpdates);
const competition = computed(() => {
  const league = hub.value?.league;
  if (!league) return "Compétition LoL";
  return [league.label, hub.value?.season].filter(Boolean).join(" ");
});
useSeoMeta({
  title: () => `${competition.value} LoL : calendrier, résultats et classement | RiftData`,
  description: () => `Suivez ${competition.value} sur RiftData : calendrier des matchs de League of Legends, horaires, scores, classement et statistiques des équipes.`,
});
</script>

<template>
  <div class="esports-page">
    <NuxtLink class="text-link back" to="/ligues">← Ligues et compétitions</NuxtLink>
    <DataState v-if="error" error message="Impossible de charger cette ligue." @retry="refresh()" />
    <DataState v-else-if="pending && !hub" loading message="Chargement de la ligue…" />
    <template v-else-if="hub">
      <header class="page-heading league-heading">
        <LeagueMark v-bind="hub.league" :size="67" />
        <div><p>{{ hub.league.location }}</p><h1>{{ hub.league.label }}</h1><p>{{ hub.league.name }}</p></div>
      </header>
      <div class="filters">
        <QuerySelect label="Saison" all="Saison récente" :model-value="filters.value('season') ?? String(hub.season ?? '')"
          :options="hub.options.seasons.map((item) => ({ value: String(item), label: String(item) }))"
          @update:model-value="(value) => filters.set({ season: value, split: undefined, phase: undefined, patch: undefined, from: undefined, to: undefined })" />
        <QuerySelect label="Split" all="Tous les splits" :model-value="filters.value('split')" :options="hub.options.splits"
          @update:model-value="(value) => filters.set({ split: value, phase: undefined, patch: undefined })" />
        <QuerySelect label="Phase" all="Toutes les phases" :model-value="filters.value('phase')" :options="hub.options.phases"
          @update:model-value="(value) => filters.set({ phase: value, patch: undefined })" />
      </div>
      <nav class="tab-row" aria-label="Sections de la ligue">
        <NuxtLink v-for="tab in tabs" :key="tab.value" :aria-current="active === tab.value ? 'true' : undefined"
          :to="filters.to({ tab: tab.value === 'overview' ? undefined : tab.value, from: undefined, to: undefined, team: undefined })">
          {{ tab.label }}
        </NuxtLink>
      </nav>
      <template v-if="active === 'overview'">
        <p class="caption">Retrouvez les prochains matchs de {{ competition }}, les résultats des séries et les liens vers le classement, les équipes et leurs statistiques.</p>
        <div class="split-grid">
          <section>
            <div class="section-heading"><h2>À l’affiche</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'calendar' })">Calendrier →</NuxtLink></div>
            <div v-if="hub.next.length" class="fixture-list"><MatchCard v-for="match in hub.next" :key="match.id" :match="match" show-date /></div>
            <DataState v-else message="Aucun match programmé sur la période sélectionnée." />
          </section>
          <section>
            <div class="section-heading"><h2>Derniers résultats</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'results' })">Résultats →</NuxtLink></div>
            <div v-if="hub.results.length" class="fixture-list"><MatchCard v-for="match in hub.results" :key="match.id" :match="match" show-date /></div>
            <DataState v-else message="Aucun résultat publié dans ce périmètre." />
          </section>
        </div>
      </template>
      <CalendarView v-else-if="active === 'calendar' || active === 'results'" :league="code" :season="hub.season" :status="active === 'calendar' ? 'all' : 'finished'" />
      <section v-else-if="active === 'standings'" class="league-groups">
        <div class="section-heading">
          <h2>{{ hub.standings.official ? "Classement officiel" : "Classement recalculé" }}</h2>
          <span class="caption">{{ hub.standings.source }}<template v-if="hub.standings.observedAt"> · {{ dateLabel(hub.standings.observedAt) }}</template></span>
        </div>
        <p v-if="!hub.standings.official && hub.standings.groups.length" class="caption no-margin">Bilan de saison régulière et de groupes. La colonne rang est réservée au classement officiel.</p>
        <DataState v-if="!hub.standings.groups.length" message="Aucun classement disponible pour cette phase." />
        <section v-for="group in hub.standings.groups" :key="group.label">
          <h3>{{ group.label || hub.league.label }}</h3>
          <div class="table-wrap" tabindex="0" :aria-label="`Classement ${group.label}`">
            <table class="data-table">
              <thead><tr><th v-if="hub.standings.official" scope="col">Rang</th><th scope="col">Équipe</th><th scope="col">Séries gagnées</th><th scope="col">Séries perdues</th><th scope="col">Séries nulles</th><th scope="col">Parties gagnées</th><th scope="col">Parties perdues</th></tr></thead>
              <tbody><tr v-for="row in group.rows" :key="row.key">
                <td v-if="hub.standings.official">{{ row.rank ?? "—" }}</td><th scope="row"><NuxtLink :to="entityPath('team', row.key)">{{ row.name }}</NuxtLink></th>
                <td>{{ row.wins }}</td><td>{{ row.losses }}</td><td>{{ row.draws }}</td><td>{{ row.gamesWon ?? "—" }}</td><td>{{ row.gamesLost ?? "—" }}</td>
              </tr></tbody>
            </table>
          </div>
        </section>
      </section>
      <section v-else-if="active === 'teams'">
        <div class="section-heading"><h2>Équipes de la sélection</h2></div>
        <div v-if="hub.teams.length" class="tiles">
          <NuxtLink v-for="team in hub.teams" :key="team.key" class="surface surface-link team-tile" :to="entityPath('team', team.key)">
            <TeamLogo v-bind="team" :size="37" /> <strong>{{ team.name }}</strong>
          </NuxtLink>
        </div>
        <DataState v-else message="Aucune équipe confirmée pour cette sélection." />
      </section>
      <StatsBoard v-else-if="active === 'stats'" :league="code" :season="hub.season" />

      <section v-if="showBrackets && brackets.length" class="league-groups">
        <div class="section-heading"><h2>Tableaux de compétition</h2><span class="caption">Liquipedia</span></div>
        <TournamentBracket v-for="bracket in brackets" :key="bracket.id" :bracket="bracket"
          :initially-open="bracket.id === openBracket" :context="bracketContexts.get(bracket.id)" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.back { justify-self: start; }
.league-heading { display: flex; align-items: center; gap: 16px; }
.league-groups { display: grid; gap: 12px; }
.league-groups .section-heading, .league-groups h3 { margin: 0 0 7px; }
.team-tile { display: flex; align-items: center; gap: 12px; }
</style>
