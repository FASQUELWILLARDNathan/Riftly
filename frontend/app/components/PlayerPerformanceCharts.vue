<script setup lang="ts">
import type { Api, PlayerPerformance } from "~/api/esports";
import type { Query } from "~/composables/useEsports";
import { entityPath } from "~/utils/esports";

const props = defineProps<{ scope: Query }>();
const filters = useEsportsFilters();
const xLabel = useId();
const yLabel = useId();
const rankingLabel = useId();
const { data, pending, error, refresh } = await useEsports<Api<PlayerPerformance>>("/stats/player-performance", () => props.scope);
const players = computed(() => data.value?.data.players ?? []);
const definitions = computed(() => data.value?.data.definitions ?? []);
const metric = (id: string) => definitions.value.find((definition) => definition.id === id);
const horizontal = computed(() => metric(filters.value("metricX") ?? "") ?? metric("kda"));
const vertical = computed(() => {
  const selected = metric(filters.value("metricY") ?? "") ?? metric("damageMin");
  return selected?.id === horizontal.value?.id ? definitions.value.find((definition) => definition.id !== horizontal.value?.id) : selected;
});
const ranking = computed(() => metric(filters.value("rankMetric") ?? "") ?? metric("kda"));
const ranked = computed(() => {
  const id = ranking.value?.id;
  if (!id) return [];
  return players.value.flatMap((player) => {
    const observation = player.metrics[id];
    if (observation?.value == null) return [];
    return [{
      label: player.name, value: observation.value, covered: observation.n,
      detail: `${observation.n} ${observation.n === 1 ? "partie" : "parties"}`,
      href: entityPath("player", player.key),
    }];
  }).sort((a, b) => b.value - a.value || b.covered - a.covered || a.label.localeCompare(b.label, "fr-FR")).slice(0, 8);
});

function setAxis(axis: "metricX" | "metricY", value: string) {
  const other = axis === "metricX" ? vertical.value : horizontal.value;
  const current = axis === "metricX" ? horizontal.value : vertical.value;
  const updates = value === other?.id
    ? { [axis]: value, [axis === "metricX" ? "metricY" : "metricX"]: current?.id }
    : { [axis]: value };
  return filters.set({ ...updates, page: filters.value("page") });
}
</script>

<template>
  <DataState v-if="error" error message="Impossible de charger les graphiques des joueurs." @retry="refresh()" />
  <DataState v-else-if="pending && !data" loading message="Chargement des performances des joueurs…" />
  <div v-else class="performance-grid">
    <PlayerScatterPlot :players="players" :horizontal="horizontal" :vertical="vertical" :pending="pending">
      <template #controls>
        <div class="axis-controls">
          <label class="field">
            <span :id="xLabel">Axe X</span>
            <select class="filter-input" :aria-labelledby="xLabel" :value="horizontal?.id" @change="setAxis('metricX', ($event.target as HTMLSelectElement).value)">
              <option v-for="definition in definitions" :key="definition.id" :value="definition.id" :title="definition.formula">{{ definition.label }}</option>
            </select>
          </label>
          <label class="field">
            <span :id="yLabel">Axe Y</span>
            <select class="filter-input" :aria-labelledby="yLabel" :value="vertical?.id" @change="setAxis('metricY', ($event.target as HTMLSelectElement).value)">
              <option v-for="definition in definitions" :key="definition.id" :value="definition.id" :title="definition.formula">{{ definition.label }}</option>
            </select>
          </label>
        </div>
      </template>
    </PlayerScatterPlot>
    <StatBars title="Meilleures performances" :points="ranked" :unit="ranking?.unit" :pending="pending"
      caption="Jusqu’à 8 joueurs · parties couvertes par la métrique">
      <template #controls>
        <label class="field rank-control">
          <span :id="rankingLabel">Indicateur</span>
          <select class="filter-input" :aria-labelledby="rankingLabel" :value="ranking?.id"
            @change="filters.set({ rankMetric: ($event.target as HTMLSelectElement).value, page: filters.value('page') })">
            <option v-for="definition in definitions" :key="definition.id" :value="definition.id" :title="definition.formula">{{ definition.label }}</option>
          </select>
        </label>
      </template>
    </StatBars>
  </div>
</template>

<style scoped>
.performance-grid { display: grid; min-width: 0; gap: 14px; align-items: start; }
.axis-controls { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
.axis-controls .field, .rank-control { max-width: 100%; }
@media (min-width: 1100px) {
  .performance-grid { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); align-items: stretch; }
}
@media (max-width: 460px) {
  .axis-controls { display: grid; width: 100%; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
