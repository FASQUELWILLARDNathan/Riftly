<script setup lang="ts">
import type { Api, Definition, EntityType, Role, StatRow } from "~/api/esports";
import { dateLabel, metricText, roleLabels } from "~/utils/esports";

const props = defineProps<{ type: EntityType }>();
const filters = useEsportsFilters();
type Comparison = { entries: StatRow[]; definitions: Definition[]; scope: { season?: number; role?: Role; from?: string; to?: string } };
const { data, pending, error, refresh } = await useEsports<Api<Comparison>>("/compare", () => ({
  type: props.type, ...filters.query(["first", "second", "season", "from", "to", "role"]),
}));
const result = computed(() => data.value?.data);
const featured = computed(() => props.type === "teams" ? ["seriesWinRate", "winRate", "elo", "goldMin"] : ["winRate", "kda", "goldMin", "damageMin"]);
function valueFor(entry: StatRow, definition: Definition) { return entry.metrics[definition.id]?.value ?? null; }
function width(entry: StatRow, definition: Definition) {
  const maximum = Math.max(0, ...(result.value?.entries ?? []).map((item) => Math.abs(valueFor(item, definition) ?? 0)));
  return maximum ? `${100 * Math.abs(valueFor(entry, definition) ?? 0) / maximum}%` : "0%";
}
</script>

<template>
  <DataState v-if="error" error message="Impossible de comparer cette sélection. Vérifiez la période et les deux profils." @retry="refresh()" />
  <DataState v-else-if="pending" loading message="Calcul du comparatif…" />
  <template v-else-if="result">
    <p class="caption no-margin">
      {{ result.scope.season ? `Saison ${result.scope.season}` : "Toutes saisons dans la période" }}
      <template v-if="result.scope.from"> · Depuis le {{ dateLabel(`${result.scope.from}T12:00:00Z`) }}</template>
      <template v-if="result.scope.to"> · Jusqu’au {{ dateLabel(`${result.scope.to}T12:00:00Z`) }}</template>
      <template v-if="type === 'players'"> · {{ result.scope.role ? roleLabels[result.scope.role] : "Tous les rôles" }}</template>
    </p>
    <div class="split-grid">
      <section v-for="definition in result.definitions.filter((item) => featured.includes(item.id))" :key="definition.id" class="surface">
        <h2>{{ definition.label }}</h2>
        <div v-for="(entry, index) in result.entries" :key="entry.key" class="comparison-bar">
          <span>{{ entry.name }}</span><strong>{{ metricText(entry.metrics[definition.id], definition.unit) }}</strong>
          <div v-if="valueFor(entry, definition) !== null" class="bar" aria-hidden="true"><i :class="{ second: index === 1 }" :style="{ width: width(entry, definition) }"></i></div>
        </div>
      </section>
    </div>
    <div class="table-wrap" tabindex="0" aria-label="Toutes les métriques du comparatif">
      <table class="data-table">
        <thead><tr><th scope="col">Métrique</th><th v-for="entry in result.entries" :key="entry.key" scope="col">{{ entry.name }}</th></tr></thead>
        <tbody><tr v-for="definition in result.definitions" :key="definition.id">
          <th scope="row" :title="definition.formula">{{ definition.label }}</th>
          <td v-for="entry in result.entries" :key="entry.key">{{ metricText(entry.metrics[definition.id], definition.unit) }}
            <small v-if="entry.metrics[definition.id]?.value != null" class="caption"> · n={{ entry.metrics[definition.id]!.n }}</small></td>
        </tr></tbody>
      </table>
    </div>
  </template>
</template>

<style scoped>
.comparison-bar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 8px; margin: 8px 0 0; font-size: .82rem; }
.comparison-bar .bar { grid-column: 1/-1; height: 6px; background: var(--bg-surface-raised); border-radius: 5px; overflow: hidden; }
.comparison-bar i { display: block; height: 100%; background: var(--accent-strong); }
.comparison-bar i.second { background: var(--text-secondary); }
</style>
