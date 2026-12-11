<script setup lang="ts">
import type { Api, EntityType, League, StatPage } from "~/api/esports";
import { entityPath, metricValue, roleOptions } from "~/utils/esports";

const props = defineProps<{ league?: string; season?: number | null }>();
const filters = useEsportsFilters();
const type = computed<EntityType>(() => filters.value("type") === "teams" ? "teams" : "players");
const key = computed(() => type.value === "teams" ? "team" : "player");
const scope = computed(() => ({
  ...filters.query(["split", "phase", "patch", "from", "to", "min", "q"]),
  league: props.league ?? filters.value("league"), season: filters.value("season") ?? props.season ?? undefined,
  role: type.value === "players" ? filters.value("role") : undefined,
}));
const query = computed(() => ({ ...scope.value, ...filters.query(["page", "sort", "direction"]), type: type.value }));
const [{ data, pending, error, refresh }, { data: leagueList }] = await Promise.all([
  useEsports<StatPage>("/stats", query),
  props.league ? { data: ref<Api<League[]>>() } : useEsports<Api<League[]>>("/leagues"),
]);
const term = ref(filters.value("q") ?? "");
watch(() => filters.value("q"), (value) => { term.value = value ?? ""; });
const min = ref(filters.value("min") ?? "1");
watch(() => filters.value("min"), (value) => { min.value = value ?? "1"; });

const defaultColumns = {
  players: ["games", "winRate", "kda", "csMin", "goldMin", "damageMin", "kp", "champions"],
  teams: ["series", "seriesWinRate", "games", "winRate", "elo", "duration", "goldMin", "dragonControl"],
};
const columns = reactive<Record<EntityType, string[]>>({ players: [...defaultColumns.players], teams: [...defaultColumns.teams] });
const selected = computed(() => (data.value?.definitions ?? []).filter((definition) => columns[type.value].includes(definition.id)));
const direction = computed(() => filters.value("direction") === "asc" ? "asc" : "desc");
const chartMetric = computed(() => data.value?.definitions.find((item) => item.id === data.value?.sort));
const chartPoints = computed(() => {
  const metricId = chartMetric.value?.id;
  if (!metricId) return [];
  return (data.value?.data ?? []).flatMap((row) => {
    const metric = row.metrics[metricId];
    if (metric?.value == null) return [];
    return [{ label: row.name, value: metric.value, detail: `n=${metric.n}`, href: entityPath(key.value, row.key) }];
  }).slice(0, 6);
});
const choices = (values: (string | number)[] = []) => values.map((value) => ({ value: String(value), label: String(value) }));
function sort(id: string) {
  return filters.set({ sort: id, direction: data.value?.sort === id && direction.value === "desc" ? "asc" : "desc" });
}
</script>

<template>
  <section class="stats-board">
    <nav class="tab-row" aria-label="Type de statistiques">
      <NuxtLink v-for="group in [{ value: 'players', label: 'Joueurs' }, { value: 'teams', label: 'Équipes' }]" :key="group.value"
        :aria-current="type === group.value ? 'true' : undefined" :to="filters.to({ type: group.value, sort: undefined, direction: undefined, role: undefined })">
        {{ group.label }}
      </NuxtLink>
    </nav>
    <div class="filters">
      <QuerySelect v-if="!league" label="Ligue" all="Toutes les ligues" :model-value="filters.value('league')"
        :options="(leagueList?.data ?? []).map((item) => ({ value: item.code, label: item.label }))"
        @update:model-value="(value) => filters.set({ league: value, split: undefined, phase: undefined, patch: undefined })" />
      <QuerySelect v-if="!season" label="Saison" :all="filters.value('from') || filters.value('to') ? 'Dans la période' : 'Dernière saison'"
        :model-value="filters.value('season')" :options="choices(data?.options.seasons)"
        @update:model-value="(value) => filters.set({ season: value, split: undefined, phase: undefined, patch: undefined })" />
      <QuerySelect v-if="!league && data?.options.splits.length" label="Split" all="Tous les splits" :model-value="filters.value('split')"
        :options="data.options.splits" @update:model-value="(value) => filters.set({ split: value, patch: undefined })" />
      <QuerySelect v-if="!league && data?.options.phases.length" label="Phase" all="Toutes les phases" :model-value="filters.value('phase')"
        :options="data.options.phases" @update:model-value="(value) => filters.set({ phase: value, patch: undefined })" />
      <QuerySelect v-if="data?.options.patches?.length || filters.value('patch')" label="Patch" all="Tous les patchs" :model-value="filters.value('patch')"
        :options="choices(data?.options.patches)" @update:model-value="(value) => filters.set({ patch: value })" />
      <QuerySelect v-if="type === 'players'" label="Rôle en partie" all="Tous les rôles" :model-value="filters.value('role')"
        :options="roleOptions" @update:model-value="(value) => filters.set({ role: value })" />
      <label class="field"><span>Du</span><input class="filter-input input-date" type="date" :value="filters.value('from') ?? ''"
        @change="filters.set({ from: ($event.target as HTMLInputElement).value, patch: undefined })"></label>
      <label class="field"><span>Au</span><input class="filter-input input-date" type="date" :value="filters.value('to') ?? ''"
        @change="filters.set({ to: ($event.target as HTMLInputElement).value, patch: undefined })"></label>
      <form class="field" @submit.prevent="filters.set({ min })">
        <label for="stats-min" class="field-label">Parties minimum</label>
        <div class="filter-form"><input id="stats-min" v-model="min" class="filter-input min-input" type="number" min="0" max="100000" required>
          <button class="btn" type="submit">Appliquer</button></div>
      </form>
      <form class="field filter-wide" @submit.prevent="filters.set({ q: term })">
        <label for="stats-search" class="field-label">Nom</label>
        <div class="filter-form"><input id="stats-search" v-model="term" class="filter-input" type="search" maxlength="100">
          <button class="btn" type="submit">Filtrer</button></div>
      </form>
    </div>

    <PlayerPerformanceCharts v-if="type === 'players' && scope.league" :scope="scope" />
    <StatBars v-else-if="data && !error && data.pagination.total" :points="chartPoints" :unit="chartMetric?.unit" :pending="pending"
      :title="type === 'teams' ? 'Comparatif des équipes' : 'Comparatif des joueurs'"
      :caption="`Page ${data.pagination.page} · jusqu’à six valeurs, dans l’ordre du tableau`">
      <template #controls>
        <label class="field chart-control">
          <span>Indicateur</span>
          <select class="filter-input" :value="chartMetric?.id"
            @change="filters.set({ sort: ($event.target as HTMLSelectElement).value, direction: 'desc' })">
            <option v-for="definition in data.definitions" :key="definition.id" :value="definition.id">{{ definition.label }}</option>
          </select>
        </label>
      </template>
    </StatBars>
    <DataState v-if="error" error message="Impossible de charger les statistiques de cette sélection." @retry="refresh()" />
    <DataState v-else-if="pending" loading message="Calcul des statistiques…" />
    <DataState v-else-if="!data?.data.length" message="Aucune observation pour cette sélection. Vous pouvez élargir la période ou réduire le minimum de parties." />
    <template v-else>
      <div class="tool-row">
        <span class="caption">{{ data.pagination.total }} {{ type === 'teams' ? 'équipes' : 'joueurs' }}<template v-if="data.season"> · Saison {{ data.season }}</template></span>
        <label v-if="type === 'players' && scope.league" class="field table-sort">
          <span>Trier le tableau par</span>
          <select class="filter-input" :value="data.sort" @change="filters.set({ sort: ($event.target as HTMLSelectElement).value, direction: 'desc' })">
            <option v-for="definition in data.definitions" :key="definition.id" :value="definition.id">{{ definition.label }}</option>
          </select>
        </label>
        <details class="columns">
          <summary class="btn">Colonnes</summary>
          <div class="column-menu">
            <label v-for="column in data.definitions" :key="column.id" :title="column.formula">
              <input v-model="columns[type]" type="checkbox" :value="column.id"> {{ column.label }}
            </label>
          </div>
        </details>
      </div>
      <div class="table-wrap" tabindex="0" :aria-label="`Tableau des statistiques ${type === 'teams' ? 'des équipes' : 'des joueurs'}`">
        <table class="data-table stat-table">
          <thead><tr>
            <th scope="col">{{ type === "teams" ? "Équipe" : "Joueur" }}</th>
            <th v-for="column in selected" :key="column.id" scope="col" class="metric-heading" :aria-sort="data.sort === column.id ? (direction === 'asc' ? 'ascending' : 'descending') : undefined">
              <button type="button" :title="column.formula" @click="sort(column.id)">
                {{ column.label }} <span aria-hidden="true">{{ data.sort === column.id ? (direction === "asc" ? "↑" : "↓") : "↕" }}</span>
              </button>
            </th>
          </tr></thead>
          <tbody><tr v-for="row in data.data" :key="row.key">
            <th scope="row"><NuxtLink :to="entityPath(key, row.key)">{{ row.name }}</NuxtLink><small v-if="row.context">{{ row.context }}</small></th>
            <td v-for="column in selected" :key="column.id" class="metric-cell font-mono" :class="{ 'sorted-cell': data.sort === column.id }">
              <template v-if="row.metrics[column.id]?.value != null">
                {{ metricValue(row.metrics[column.id]!.value!, column.unit) }}
                <small class="sample" :title="`${row.metrics[column.id]!.n} observations utilisées`">n={{ row.metrics[column.id]!.n }}</small>
              </template>
              <span v-else class="quiet" title="Donnée indisponible" aria-label="Donnée indisponible">—</span>
            </td>
          </tr></tbody>
        </table>
      </div>
      <p class="caption no-margin">n indique le nombre d’observations utilisé pour la métrique. « — » indique une donnée indisponible.</p>
      <MetricDefinitions :definitions="data.definitions" />
    </template>
    <PaginationBar v-if="data && !error" :pagination="data.pagination" />
  </section>
</template>

<style scoped>
.stats-board { display: grid; min-width: 0; gap: 14px; }
.chart-control { max-width: 100%; }
.tool-row, .filter-form { display: flex; min-width: 0; align-items: center; gap: 6px; justify-content: space-between; }
.tool-row { flex-wrap: wrap; align-items: end; padding-top: 9px; border-top: 1px solid var(--border-strong); }
.table-sort { margin-left: auto; }
.min-input { min-width: 0; width: 70px; }
.columns { position: relative; }
.columns :is(summary, label) { cursor: pointer; }
.column-menu { position: absolute; z-index: 4; top: calc(100% + 6px); right: 0; min-width: min(390px, calc(100vw - 33px)); max-height: 280px; overflow: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; background: var(--bg-surface-raised); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); padding: 12px; box-shadow: var(--shadow-card); font-size: .79rem; }
.column-menu label { display: flex; align-items: center; gap: 6px; }
.column-menu input { accent-color: var(--accent-strong); }
.stat-table th button { display: inline-flex; align-items: baseline; gap: 5px; background: none; padding: 0; border: 0; color: inherit; font: inherit; text-transform: inherit; letter-spacing: inherit; cursor: pointer; white-space: nowrap; }
.stat-table th button:hover, .stat-table th[aria-sort] button { color: var(--accent-strong); }
.stat-table th[aria-sort] { box-shadow: inset 0 -2px var(--accent); }
.stat-table th:first-child { position: sticky; left: 0; min-width: 128px; z-index: 1; border-right: 1px solid var(--border-subtle); }
.stat-table th[scope="row"] { color: var(--text-primary); background: var(--bg-surface); font-size: .84rem; }
.stat-table tbody tr:hover th[scope="row"] { background: var(--bg-hover); }
.stat-table th[scope="row"] a:hover { color: var(--accent-strong); }
.metric-heading, .metric-cell { text-align: right; }
.metric-cell { min-width: 84px; font-size: .81rem; font-weight: 500; }
.metric-cell.sorted-cell { color: var(--accent-strong); }
.stat-table :is(th, td) small { display: block; font-size: .66rem; color: var(--text-secondary); font-weight: 500; margin-top: 2px; }
@media (max-width: 380px) {
  .filter-form .btn { padding-inline: 8px; }
}
</style>
