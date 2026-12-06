<script setup lang="ts">
import type { ChartPoint } from "~/api/esports";
import { metricValue } from "~/utils/esports";

const props = defineProps<{
  title: string; points: ChartPoint[]; percentage?: boolean; sampleUnit: "partie" | "série"; caption?: string;
}>();

const available = computed(() => props.points.flatMap((point) => point.value == null ? [] : [{ ...point, value: point.value }]));
const min = computed(() => props.percentage ? 0 : Math.floor(Math.min(...available.value.map((point) => point.value)) / 25) * 25 - 25);
const max = computed(() => props.percentage ? 100 : Math.ceil(Math.max(...available.value.map((point) => point.value)) / 25) * 25 + 25);
const ticks = computed(() => [max.value, (max.value + min.value) / 2, min.value]);
const height = (value: number) => 100 * (value - min.value) / (max.value - min.value);
const format = (value: number) => metricValue(value, props.percentage ? "percent" : "number");
const months = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "short", year: "2-digit" });
const period = (label: string) => /^\d{4}-\d{2}$/.test(label) ? months.format(new Date(`${label}-01T00:00:00Z`)) : label;
</script>

<template>
  <figure class="surface trend">
    <figcaption class="trend-heading">
      <h2>{{ title }}</h2>
      <p v-if="caption" class="caption">{{ caption }}</p>
    </figcaption>
    <div v-if="available.length" class="trend-chart">
      <div class="trend-axis font-mono" aria-hidden="true">
        <span v-for="tick in ticks" :key="tick">{{ format(tick) }}</span>
      </div>
      <div class="trend-viewport" tabindex="0" :aria-label="title">
        <ol class="trend-list">
          <li v-for="point in available" :key="point.label">
            <strong class="font-mono">{{ format(point.value) }}</strong>
            <span class="trend-track" aria-hidden="true"><i :style="{ height: `${height(point.value)}%` }"></i></span>
            <span :title="point.label">{{ period(point.label) }}</span>
            <small>{{ point.n }} {{ sampleUnit }}{{ point.n === 1 ? "" : "s" }}</small>
          </li>
        </ol>
      </div>
    </div>
    <p v-else class="caption">Donnée indisponible.</p>
  </figure>
</template>

<style scoped>
.trend { --plot-height: 100px; position: relative; margin: 0; border-block-start-color: var(--border-strong); }
.trend::before { content: ""; position: absolute; inset: -1px auto auto 0; width: 42px; height: 2px; background: var(--accent); }
.trend-heading { margin-bottom: 12px; }
.trend-heading h2 { margin: 0; font-size: clamp(1.55rem, 2.7vw, 2.05rem); line-height: 1.05; }
.trend-heading p { margin: 4px 0 0; }
.trend-chart { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px; align-items: start; }
.trend-axis { block-size: var(--plot-height); margin-top: 21px; display: flex; flex-direction: column; justify-content: space-between; text-align: right; color: var(--text-tertiary); font-size: .66rem; }
.trend-viewport { overflow-x: auto; padding: 0 1px 5px; }
.trend-list { display: flex; gap: 4px; padding: 0; list-style: none; margin: 0; }
.trend-list li { flex: 1 0 54px; display: grid; grid-template-rows: 17px var(--plot-height) auto auto; justify-items: center; gap: 4px; font-size: .72rem; color: var(--text-secondary); }
.trend-list strong { color: var(--text-primary); font-size: .72rem; }
.trend-list small { font-size: .63rem; }
.trend-track { position: relative; display: flex; align-items: end; justify-content: center; width: 100%; background: var(--chart-track); box-shadow: inset 0 1px var(--border-subtle), inset 0 -1px var(--border-strong); }
.trend-track::before { content: ""; position: absolute; inset: 50% 0 auto; border-top: 1px solid var(--border-strong); }
.trend-track i { position: relative; width: min(31px, 58%); background: var(--chart-bar); }
.trend-list li:last-child .trend-track i { background: var(--chart-highlight); }
</style>
