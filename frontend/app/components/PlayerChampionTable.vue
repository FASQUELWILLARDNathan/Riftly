<script setup lang="ts">
import type { ChampionStats } from "~/api/esports";
import { championIconUrl, formatNumber, metricValue } from "~/utils/esports";

const props = defineProps<{ rows: ChampionStats[] }>();
const columns = [
  { id: "games", label: "Parties" },
  { id: "rate", label: "Victoire %" },
  { id: "kda", label: "KDA" },
] as const;
const averages = ["kpg", "dpg", "apg"];
type SortKey = typeof columns[number]["id"];
const sortBy = ref<SortKey>("games");
const descending = ref(true);
const unavailableIcons = reactive(new Set<string>());
const hasAverages = computed(() => props.rows.some((row) => averages.some((id) => row.metrics?.[id]?.value != null)));

function sortValue(row: ChampionStats, key: SortKey) {
  return key === "kda" ? row.metrics?.kda?.value ?? null : row[key];
}

const sortedRows = computed(() => [...props.rows].sort((a, b) => {
  const first = sortValue(a, sortBy.value);
  const second = sortValue(b, sortBy.value);
  const order = first === null || second === null
    ? Number(first === null) - Number(second === null)
    : descending.value ? second - first : first - second;
  return order || b.games - a.games || a.label.localeCompare(b.label, "fr-FR");
}));

function sort(key: SortKey) {
  descending.value = sortBy.value === key ? !descending.value : true;
  sortBy.value = key;
}

function numberOrDash(value: number | null | undefined) {
  return value == null ? "—" : formatNumber(value);
}
</script>

<template>
  <section class="champion-section">
    <div class="section-heading"><h2>Statistiques par champion</h2></div>
    <div v-if="rows.length" class="table-wrap" tabindex="0" aria-label="Statistiques par champion">
      <table class="data-table champions-table">
        <thead>
          <tr>
            <th scope="col">Champion</th>
            <th v-for="column in columns" :key="column.id" scope="col" class="numeric"
              :aria-sort="sortBy === column.id ? (descending ? 'descending' : 'ascending') : undefined">
              <button type="button" @click="sort(column.id)">
                {{ column.label }} <span aria-hidden="true">{{ sortBy === column.id ? (descending ? '↓' : '↑') : '↕' }}</span>
              </button>
            </th>
            <th v-if="hasAverages" scope="col" class="numeric" title="Kills, morts et assists moyens par partie">
              <abbr title="Kills, morts et assists moyens par partie">K / M / A</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in sortedRows" :key="row.label">
            <th scope="row">
              <div class="champion-name">
                <span class="champion-icon" aria-hidden="true">
                  {{ row.label.slice(0, 2).toUpperCase() }}
                  <img v-if="!unavailableIcons.has(row.label)" :src="championIconUrl(row.label)" alt="" width="32" height="32"
                    loading="lazy" decoding="async" @error="unavailableIcons.add(row.label)">
                </span>
                <span>{{ row.label }}</span>
              </div>
            </th>
            <td class="numeric">{{ row.games }}</td>
            <td class="numeric">
              <span v-if="row.rate !== null" class="winrate">
                <span class="winrate-bar" :style="{ '--winrate': `${row.rate}%` }">{{ metricValue(row.rate, 'percent') }}</span>
                <span class="caption winrate-count" :title="`${row.wins} victoires, ${row.losses} défaites`">
                  <span aria-hidden="true">{{ row.wins }} V · {{ row.losses }} D</span>
                  <span class="visually-hidden">{{ row.wins }} victoires, {{ row.losses }} défaites</span>
                </span>
              </span>
              <span v-else class="quiet" aria-label="Donnée indisponible">—</span>
            </td>
            <td class="numeric">{{ numberOrDash(row.metrics?.kda?.value) }}</td>
            <td v-if="hasAverages" class="numeric quiet">{{ averages.map((id) => numberOrDash(row.metrics?.[id]?.value)).join(' / ') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <DataState v-else message="Aucun champion renseigné pour cette sélection." />
  </section>
</template>

<style scoped>
.champion-section { min-width: 0; }
.champions-table :is(th, td) { padding-block: 7px; }
.numeric { text-align: center; }
.champions-table button { padding: 3px 0; border: 0; background: none; color: inherit; font: inherit; text-transform: inherit; letter-spacing: inherit; cursor: pointer; }
.champions-table th[aria-sort] button, .champions-table button:hover { color: var(--accent-strong); }
.champions-table abbr { text-decoration-color: var(--text-tertiary); text-underline-offset: 3px; }
.champion-name { display: flex; align-items: center; gap: 9px; white-space: normal; }
.champion-icon { position: relative; display: grid; place-items: center; flex: none; width: 32px; height: 32px; overflow: hidden; border: 1px solid var(--border-strong); border-radius: var(--radius-md); background: var(--bg-surface-raised); color: var(--accent-strong); }
.champion-icon img { position: absolute; inset: 0; width: 100%; height: 100%; }
.winrate { display: inline-grid; gap: 2px; width: clamp(5rem, 14vw, 8rem); max-width: 100%; }
.winrate-bar { display: grid; place-items: center; min-height: 23px; border-radius: var(--radius-md); background: linear-gradient(to right, #225c47 var(--winrate), #793640 var(--winrate)); color: #fff; font-weight: 700; }
.winrate-count { font-size: .68rem; }
@media (max-width: 640px) {
  .champions-table :is(th, td) { padding-inline: 8px; }
  .champions-table thead th { font-size: .88rem; }
  .champions-table th:first-child { position: sticky; left: 0; z-index: 1; border-right: 1px solid var(--border-subtle); }
  .champions-table th[scope="row"] { background: var(--bg-surface); }
  .champion-name { gap: 6px; min-width: 90px; }
  .champion-icon { width: 26px; height: 26px; }
}
</style>
