<script setup lang="ts">
import type { Api, LeagueHub } from "~/api/esports";
import { dateLabel, entityPath, fixturePath } from "~/utils/esports";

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
useSeoMeta({ title: () => `${hub.value?.league.label ?? "Ligue"} · RiftData`, description: () => hub.value?.league.name ?? "Compétition League of Legends" });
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
        <div class="split-grid">
          <section>
            <div class="section-heading"><h2>À l’affiche</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'calendar' })">Calendrier →</NuxtLink></div>
            <div v-if="hub.next.length" class="fixture-list"><MatchCard v-for="match in hub.next" :key="match.id" :match="match" /></div>
            <DataState v-else message="Aucun match programmé sur la période sélectionnée." />
          </section>
          <section>
            <div class="section-heading"><h2>Derniers résultats</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'results' })">Résultats →</NuxtLink></div>
            <div v-if="hub.results.length" class="fixture-list"><MatchCard v-for="match in hub.results" :key="match.id" :match="match" /></div>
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

      <section v-if="(active === 'overview' || active === 'standings') && hub.brackets.length" class="league-groups">
        <div class="section-heading"><h2>Tableaux de compétition</h2><span class="caption">Liquipedia</span></div>
        <details v-for="(bracket, index) in hub.brackets" :key="bracket.id" class="surface" :open="index === 0 || undefined">
          <summary>{{ bracket.label }}</summary>
          <div class="bracket" tabindex="0" :aria-label="`Bracket ${bracket.label}`">
            <section v-for="round in bracket.rounds" :key="round.round">
              <h3>Tour {{ round.round + 1 }}</h3>
              <div v-for="match in round.matches" :key="match.id" class="bracket-match">
                <MatchCard :match="match" />
                <div v-if="match.previous.length" class="caption parent-links">
                  Provenance
                  <NuxtLink v-for="(previous, slot) in match.previous" :key="previous" class="text-link" :to="fixturePath(previous)">Série {{ slot + 1 }}</NuxtLink>
                </div>
              </div>
            </section>
          </div>
        </details>
      </section>
    </template>
  </div>
</template>

<style scoped>
.back { justify-self: start; }
.league-heading { display: flex; align-items: center; gap: 16px; }
.league-groups { display: grid; gap: 12px; }
.league-groups .section-heading, .league-groups h3 { margin: 0 0 7px; }
.league-groups summary { font-weight: 700; cursor: pointer; }
.team-tile { display: flex; align-items: center; gap: 12px; }
.bracket { display: flex; gap: 12px; overflow-x: auto; margin-top: 12px; padding: 3px 2px 6px; }
.bracket section { min-width: 290px; }
.bracket-match { padding: 0 0 7px; }
.parent-links { margin: 3px 0 0; display: flex; gap: 6px; }
</style>
