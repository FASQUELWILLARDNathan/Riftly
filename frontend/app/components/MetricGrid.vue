<script setup lang="ts">
import type { Definition, Metric } from "~/api/esports";
import { metricText } from "~/utils/esports";

defineProps<{ definitions: Definition[]; metrics: Record<string, Metric> }>();
</script>

<template>
  <div class="metric-grid">
    <details v-for="definition in definitions" :key="definition.id" class="metric">
      <summary>
        <span>{{ definition.label }}</span>
        <strong :class="{ 'unknown-value': metrics[definition.id]?.value == null }">{{ metricText(metrics[definition.id], definition.unit) }}</strong>
        <small v-if="metrics[definition.id]?.value != null">{{ metrics[definition.id]!.n }} observations</small>
      </summary>
      <p class="caption">{{ definition.formula }}</p>
    </details>
  </div>
</template>

<style scoped>
.metric-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 159px), 1fr)); gap: 7px; align-items: start; }
.metric { min-width: 0; padding: 11px 12px; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-surface); }
.metric[open] { border-block-start-color: var(--accent); }
.metric summary { display: grid; gap: 5px; cursor: pointer; }
.metric summary span { color: var(--text-secondary); font-size: .78rem; min-height: 1.15em; }
.metric strong { font: 700 1.27rem/1.2 var(--font-mono); }
.metric strong.unknown-value { color: var(--text-secondary); font: 500 .75rem/1.2 var(--font-body); }
.metric small { font-size: .68rem; color: var(--text-secondary); }
.metric p { margin: 8px 0 0; }
</style>
