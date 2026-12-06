<script setup lang="ts">
import type { Api, EntityType, League } from "~/api/esports";
import { roleOptions } from "~/utils/esports";

const props = defineProps<{ type: EntityType }>();
const isTeam = computed(() => props.type === "teams");
const filters = useEsportsFilters();
const { data } = await useEsports<Api<League[]>>("/leagues");
const seasons = computed(() => [...new Set(data.value?.data.flatMap((league) => league.seasons) ?? [])]
  .sort((a, b) => b - a).map((season) => ({ value: String(season), label: String(season) })));
const ready = computed(() => filters.value("first") && filters.value("second") && filters.value("first") !== filters.value("second"));
</script>

<template>
  <div class="esports-page">
    <NuxtLink class="text-link" :to="isTeam ? '/equipes' : '/joueurs'">← {{ isTeam ? "Équipes" : "Joueurs" }}</NuxtLink>
    <header class="page-heading"><h1>{{ isTeam ? "Comparer deux équipes" : "Comparer deux joueurs" }}</h1></header>
    <div class="filters">
      <EntityPicker :label="isTeam ? 'Première équipe' : 'Premier joueur'" :type="type" :model-value="filters.value('first')"
        @update:model-value="(value) => filters.set({ first: value })" />
      <EntityPicker :label="isTeam ? 'Deuxième équipe' : 'Deuxième joueur'" :type="type" :model-value="filters.value('second')"
        @update:model-value="(value) => filters.set({ second: value })" />
      <QuerySelect label="Saison" :all="filters.value('from') || filters.value('to') ? 'Dans la période' : 'Dernière saison'"
        :options="seasons" :model-value="filters.value('season')" @update:model-value="(value) => filters.set({ season: value })" />
      <QuerySelect v-if="!isTeam" label="Rôle en partie" all="Tous les rôles" :options="roleOptions" :model-value="filters.value('role')"
        @update:model-value="(value) => filters.set({ role: value })" />
      <label class="field"><span>Du</span><input class="filter-input input-date" type="date" :value="filters.value('from') ?? ''"
        @change="filters.set({ from: ($event.target as HTMLInputElement).value })"></label>
      <label class="field"><span>Au</span><input class="filter-input input-date" type="date" :value="filters.value('to') ?? ''"
        @change="filters.set({ to: ($event.target as HTMLInputElement).value })"></label>
    </div>
    <ComparisonResults v-if="ready" :type="type" />
    <DataState v-else message="Choisissez deux profils différents pour lancer la comparaison." />
  </div>
</template>
