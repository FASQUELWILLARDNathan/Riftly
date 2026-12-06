<script setup lang="ts">
import type { ModelScore } from "~/api/esports";
import { formatNumber } from "~/utils/esports";

defineProps<{ bins: ModelScore["calibration"] }>();
const percent = (value: number) => `${formatNumber(100 * value)} %`;
</script>

<template>
  <figure class="surface calibration">
    <figcaption class="section-heading"><h3>Calibration · Elo et forme</h3></figcaption>
    <template v-if="bins.length">
      <p class="caption">Fréquence observée des victoires</p>
      <div class="plot">
        <span v-for="bin in bins" :key="bin.predicted" class="plot-point" tabindex="0"
          :style="{ left: `${100 * bin.predicted}%`, bottom: `${100 * bin.observed}%` }"
          :title="`${percent(bin.predicted)} estimé · ${percent(bin.observed)} observé · n=${bin.n}`"
          :aria-label="`${percent(bin.predicted)} estimé, ${percent(bin.observed)} observé, ${bin.n} séries`"></span>
      </div>
      <div class="axis caption"><span>0 %</span><span>Probabilité estimée</span><span>100 %</span></div>
      <details class="caption"><summary>Valeurs par tranche</summary>
        <ul><li v-for="bin in bins" :key="bin.predicted">{{ percent(bin.predicted) }} estimé · {{ percent(bin.observed) }} observé · {{ bin.n }} séries</li></ul>
      </details>
    </template>
    <p v-else class="caption">Échantillon insuffisant pour la calibration.</p>
  </figure>
</template>

<style scoped>
.calibration { margin: 0; }
.calibration p { margin: 5px 0 7px; }
.plot { position: relative; aspect-ratio: 1.8; max-height: 225px; border: 1px solid var(--border-strong); margin: 0 6px; background: var(--bg-base); }
.plot::before { content: ""; position: absolute; inset: 0; clip-path: polygon(0 100%, .65% 100%, 100% .65%, 100% 0); background: var(--border-strong); pointer-events: none; }
.plot-point { position: absolute; width: 10px; height: 10px; border-radius: 50%; background: var(--accent-strong); border: 1px solid var(--bg-base); transform: translate(-50%, 50%); }
.axis { display: flex; justify-content: space-between; gap: 5px; margin-top: 3px; }
.calibration details { margin-top: 6px; }
.calibration summary { cursor: pointer; }
</style>
