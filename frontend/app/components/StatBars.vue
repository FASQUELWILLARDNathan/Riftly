<script setup lang="ts">
import type { Definition } from "~/api/esports";
import { metricValue } from "~/utils/esports";

const props = withDefaults(defineProps<{
  title: string;
  points: { label: string; value: number | null; href?: string; detail?: string }[];
  unit?: Definition["unit"];
  caption?: string;
  pending?: boolean;
}>(), { unit: "number" });

const domain = computed(() => {
  const values = props.points.flatMap(({ value }) => value == null ? [] : [value]);
  const min = Math.min(0, ...values);
  const max = Math.max(props.unit === "percent" ? 100 : 0, ...values);
  return { min, max: max === min ? min + 1 : max };
});

function position(value: number) {
  return 100 * (value - domain.value.min) / (domain.value.max - domain.value.min);
}

function barStyle(value: number) {
  const from = position(0);
  const to = position(value);
  return { insetInlineStart: `${Math.min(from, to)}%`, inlineSize: `${Math.abs(to - from)}%` };
}
</script>

<template>
  <figure class="surface stat-bars" :aria-busy="pending || undefined">
    <figcaption class="bar-heading">
      <div>
        <h2>{{ title }}</h2>
        <p v-if="caption" class="caption">{{ caption }}</p>
      </div>
      <slot name="controls" />
    </figcaption>
    <p v-if="pending" class="caption" role="status">Actualisation du graphique…</p>
    <div v-else-if="points.some((point) => point.value != null)" class="bar-grid">
      <div class="bar-axis" aria-hidden="true">
        <span>{{ metricValue(domain.min, unit) }}</span>
        <span>{{ metricValue(domain.max, unit) }}</span>
      </div>
      <ul class="bar-list">
        <li v-for="point in points" :key="point.href ?? point.label" class="bar-row">
          <div class="bar-name">
            <NuxtLink v-if="point.href" :to="point.href">{{ point.label }}</NuxtLink>
            <span v-else>{{ point.label }}</span>
          </div>
          <span class="bar-track" aria-hidden="true">
            <i v-if="point.value != null" class="bar-fill" :class="{ negative: point.value < 0 }" :style="barStyle(point.value)"></i>
            <i v-if="domain.min < 0 && domain.max > 0" class="bar-zero" :style="{ insetInlineStart: `${position(0)}%` }"></i>
          </span>
          <div class="bar-value font-mono">
            <strong v-if="point.value != null">{{ metricValue(point.value, unit) }}</strong>
            <span v-else aria-label="Donnée indisponible">—</span>
            <small v-if="point.detail">{{ point.detail }}</small>
          </div>
        </li>
      </ul>
    </div>
    <p v-else class="caption">Aucune valeur disponible pour cette sélection.</p>
  </figure>
</template>

<style scoped>
.stat-bars {
  --bar-columns: minmax(0, 1fr) minmax(36px, 2fr) minmax(86px, max-content);
  position: relative;
  margin: 0;
  border-block-start-color: var(--border-strong);
}
.stat-bars::before { content: ""; position: absolute; inset: -1px auto auto 0; width: 42px; height: 2px; background: var(--accent); }
.bar-heading { display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 12px; }
.bar-heading h2 { margin: 0; font-size: clamp(1.55rem, 2.7vw, 2.05rem); line-height: 1.05; }
.bar-heading p { margin: 4px 0 0; }
.bar-grid { display: grid; grid-template-columns: var(--bar-columns); column-gap: 12px; }
.bar-list { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; margin: 0; padding: 0; list-style: none; }
.bar-row { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: center; padding: 5px 0; min-height: 36px; border-block-end: 1px solid var(--border-subtle); }
.bar-row:last-child { border-block-end: 0; }
.bar-axis { grid-column: 2; display: flex; justify-content: space-between; gap: 5px; margin: 0 0 1px; color: var(--text-tertiary); font: 500 .65rem/1.35 var(--font-mono); }
.bar-name { min-width: 0; font-size: .86rem; font-weight: 600; overflow-wrap: anywhere; }
.bar-name a:hover { color: var(--accent-strong); text-decoration: underline; }
.bar-track { position: relative; display: block; block-size: 9px; background: var(--chart-track); }
.bar-fill { position: absolute; inset-block: 0; background: var(--chart-bar); }
.bar-row:first-child .bar-fill { background: var(--chart-highlight); }
.bar-fill.negative, .bar-row:first-child .bar-fill.negative { background: var(--chart-negative); }
.bar-zero { position: absolute; inset-block: -2px; border-inline-start: 1px solid var(--text-tertiary); }
.bar-value { display: grid; justify-items: end; gap: 2px; font-size: .84rem; white-space: nowrap; }
.bar-value small { color: var(--text-secondary); font-size: .67rem; }
@media (max-width: 640px) {
  .stat-bars { --bar-columns: minmax(75px, 1fr) minmax(30px, 1.3fr) minmax(72px, max-content); }
  .bar-grid { column-gap: 8px; }
  .bar-name, .bar-value { font-size: .75rem; }
  .bar-value small { font-size: .62rem; }
}
</style>
