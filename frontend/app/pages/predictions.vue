<script setup lang="ts">
import type { Api, League } from "~/api/esports";

const filters = useEsportsFilters();
const { data } = await useEsports<Api<League[]>>("/leagues");
const history = computed(() => filters.value("tab") === "historique");
useSeoMeta({ title: "Prédictions LoL esport · RiftData", description: "Probabilités de victoire par série, facteurs du modèle et évaluation historique." });
</script>

<template>
  <div class="esports-page">
    <header class="page-heading"><h1>Prédictions</h1><p>Probabilités de victoire en série et évaluation du modèle RiftData.</p></header>
    <nav class="tab-row" aria-label="Sections des prédictions">
      <NuxtLink :aria-current="!history ? 'true' : undefined" :to="filters.to({ tab: undefined })">À venir</NuxtLink>
      <NuxtLink :aria-current="history ? 'true' : undefined" :to="filters.to({ tab: 'historique' })">Historique</NuxtLink>
    </nav>
    <div class="filters">
      <QuerySelect label="Ligue" all="Toutes les ligues" :options="(data?.data ?? []).map((league) => ({ value: league.code, label: league.label }))"
        :model-value="filters.value('league')" @update:model-value="(value) => filters.set({ league: value })" />
    </div>
    <PredictionHistory v-if="history" />
    <ForecastCalendar v-else />
  </div>
</template>
