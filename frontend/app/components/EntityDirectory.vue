<script setup lang="ts">
import type { Api, EntityType, League, Page, Player, Team } from "~/api/esports";
import { entityPath, roleLabels, roleOptions } from "~/utils/esports";

const props = defineProps<{ type: EntityType }>();
const filters = useEsportsFilters();
const isTeam = computed(() => props.type === "teams");
const basePath = computed(() => isTeam.value ? "/equipes" : "/joueurs");
const { data, pending, error, refresh } = await useEsports<Page<Team | Player>>(() => `/${props.type}`,
  () => filters.query(["q", "league", "team", "role", "page"]));
const { data: leagueList } = await useEsports<Api<League[]>>("/leagues");
const search = ref(filters.value("q") ?? "");
watch(() => filters.value("q"), (term) => { search.value = term ?? ""; });
const options = computed(() => (leagueList.value?.data ?? []).filter((league) => league.kind === "regional")
  .map((league) => ({ value: league.code, label: league.label })));
</script>

<template>
  <div class="esports-page">
    <header class="page-heading">
      <h1>{{ isTeam ? "Équipes" : "Joueurs" }}</h1>
      <p>{{ isTeam ? "Effectifs, matchs et performances des équipes." : "Parcours, rôles et statistiques en partie." }}</p>
    </header>
    <div class="directory-controls">
      <div class="filters">
        <form class="field filter-wide" @submit.prevent="filters.set({ q: search })">
          <label for="directory-search" class="field-label">Nom</label>
          <div class="search-field"><input id="directory-search" v-model="search" class="filter-input" type="search" maxlength="100">
            <button type="submit" class="btn">Rechercher</button></div>
        </form>
        <QuerySelect label="Ligue" all="Toutes les ligues" :model-value="filters.value('league')" :options="options"
          @update:model-value="(value) => filters.set({ league: value, team: undefined })" />
        <template v-if="!isTeam">
          <EntityPicker label="Équipe" type="teams" :league="filters.value('league')" :model-value="filters.value('team')"
            @update:model-value="(value) => filters.set({ team: value })" />
          <QuerySelect label="Rôle" all="Tous les rôles" :model-value="filters.value('role')" :options="roleOptions"
            @update:model-value="(value) => filters.set({ role: value })" />
        </template>
      </div>
      <NuxtLink class="btn compare" :to="`${basePath}/comparer`">{{ isTeam ? "Comparer deux équipes" : "Comparer deux joueurs" }} →</NuxtLink>
    </div>
    <DataState v-if="error" error message="L’annuaire est momentanément indisponible." @retry="refresh()" />
    <DataState v-else-if="pending" loading message="Chargement de l’annuaire…" />
    <DataState v-else-if="!data?.data.length" message="Aucun résultat pour cette recherche." />
    <template v-else>
      <div class="section-heading no-margin"><h2>{{ data.pagination.total }} {{ isTeam ? "équipes" : "joueurs" }}</h2></div>
      <div class="tiles">
        <NuxtLink v-for="item in data.data" :key="item.key" class="surface surface-link directory-tile" :to="entityPath(isTeam ? 'team' : 'player', item.key)">
          <TeamLogo v-if="'logourl' in item" v-bind="item" :size="40" />
          <span v-else class="player-avatar font-display" aria-hidden="true">{{ item.name.slice(0, 2).toUpperCase() }}</span>
          <div>
            <strong>{{ item.name }}</strong>
            <small v-if="'role' in item">{{ [item.role ? roleLabels[item.role] : null, item.teamName].filter(Boolean).join(" · ") || "Rôle à renseigner" }}</small>
            <small v-else>{{ item.league?.toUpperCase() ?? item.region ?? "Région à renseigner" }}</small>
          </div>
          <span aria-hidden="true" class="quiet">↗</span>
        </NuxtLink>
      </div>
    </template>
    <PaginationBar v-if="data && !error" :pagination="data.pagination" />
  </div>
</template>

<style scoped>
.directory-controls { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 11px; }
.search-field { display: flex; gap: 6px; }
.directory-tile { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; }
.directory-tile div { min-width: 0; display: grid; gap: 4px; }
.directory-tile small { color: var(--text-secondary); font-size: .73rem; }
.player-avatar { width: 40px; height: 40px; display: grid; place-items: center; background: var(--bg-surface-raised); color: var(--accent-strong); border-radius: 7px; }
</style>
