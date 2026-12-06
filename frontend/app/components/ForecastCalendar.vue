<script setup lang="ts">
import type { ForecastRow, Page } from "~/api/esports";
import { dayLabel, fixturePath } from "~/utils/esports";

const filters = useEsportsFilters();
const { data, pending, error, refresh } = await useEsports<Page<ForecastRow>>("/forecasts", () => filters.query(["league", "page"]));
</script>

<template>
  <DataState v-if="error" error message="Impossible de charger les prédictions." @retry="refresh()" />
  <DataState v-else-if="pending" loading message="Chargement des estimations…" />
  <DataState v-else-if="!data?.data.length" message="Aucun match à venir dans cette sélection. L’évaluation historique est disponible dans l’onglet Historique." />
  <template v-else>
    <article v-for="row in data.data" :key="row.match.id" class="forecast-row">
      <div>
        <p class="caption">{{ dayLabel(row.match.day) }}</p>
        <MatchCard :match="row.match" />
      </div>
      <div>
        <ProbabilityCard :match="row.match" :forecast="row.forecast" compact />
        <NuxtLink class="text-link detail-link" :to="{ path: fixturePath(row.match.id), query: { tab: 'prediction' } }">Voir les facteurs →</NuxtLink>
      </div>
    </article>
    <PaginationBar :pagination="data.pagination" />
  </template>
</template>

<style scoped>
.forecast-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(200px, .39fr); gap: 12px; align-items: end; }
.forecast-row p { margin: 0 0 5px; text-transform: capitalize; }
.detail-link { display: inline-block; font-size: .75rem; margin-top: 5px; }
@media (max-width: 700px) { .forecast-row { grid-template-columns: 1fr; gap: 6px; } }
</style>
