<script setup lang="ts">
import type { Fixture, Forecast } from "~/api/esports";
import { dateLabel } from "~/utils/esports";

defineProps<{ match: Fixture; forecast: Forecast; compact?: boolean }>();
const reliability = { low: "Limitée", medium: "Moyenne", high: "Élevée" };
</script>

<template>
  <section class="probability surface">
    <div v-if="!compact" class="section-heading"><h2>Modèle RiftData</h2><span v-if="forecast.format" class="caption">{{ forecast.format }}</span></div>
    <template v-if="forecast.display">
      <div class="probabilities">
        <div v-for="(team, index) in match.opponents" :key="index">
          <strong class="font-display">{{ forecast.display[index] }} %</strong>
          <span>{{ team.name }}</span>
        </div>
      </div>
      <div class="probability-track" aria-hidden="true"><span :style="{ width: `${forecast.display[0]}%` }"></span></div>
      <div v-if="!compact" class="factors">
        <p class="caption">Probabilité de remporter la série {{ forecast.format }}<template v-if="forecast.calculatedAt"> · Calcul le {{ dateLabel(forecast.calculatedAt, true) }}</template></p>
        <p v-if="forecast.reliability"><strong>Fiabilité des données</strong> · {{ reliability[forecast.reliability] }}</p>
        <ul class="sample-list">
          <li v-for="(team, index) in match.opponents" :key="index">{{ team.name }} · {{ forecast.coverage[index] }} séries historiques, {{ forecast.recent[index] }} utilisées pour la forme.</li>
        </ul>
        <h3>Facteurs du modèle</h3>
        <ul v-if="forecast.factors.length" class="sample-list">
          <li v-for="factor in forecast.factors" :key="factor.label"><strong>{{ factor.label }}</strong>
            · avantage {{ match.opponents[factor.side]?.name }} · {{ factor.detail }}</li>
        </ul>
        <p v-else class="caption">Les signaux disponibles sont proches pour les deux équipes.</p>
      </div>
    </template>
    <p v-else class="caption no-margin">{{ forecast.reason || "Données insuffisantes pour une estimation." }}</p>
  </section>
</template>

<style scoped>
.probabilities { display: flex; justify-content: space-between; gap: 12px; }
.probabilities > div { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; font-size: .79rem; }
.probabilities > div:last-child { text-align: right; }
.probabilities strong { font-size: clamp(1.7rem, 3.4vw, 2.8rem); line-height: 1; color: var(--accent-strong); }
.probabilities > div:last-child strong { color: var(--text-primary); }
.probability-track { height: 7px; margin-top: 9px; overflow: hidden; background: var(--border-strong); }
.probability-track span { display: block; height: 100%; background: var(--accent-strong); }
.factors { margin-top: 14px; font-size: .88rem; }
.factors h3 { margin: 15px 0 6px; }
.sample-list { font-size: .84rem; padding-left: 18px; margin: 6px 0 0; color: var(--text-secondary); }
.sample-list li + li { margin-top: 5px; }
</style>
