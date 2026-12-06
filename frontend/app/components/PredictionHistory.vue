<script setup lang="ts">
import type { ForecastHistory } from "~/api/esports";
import { dateLabel, fixturePath, formatNumber } from "~/utils/esports";

const filters = useEsportsFilters();
const { data, pending, error, refresh } = await useEsports<ForecastHistory>("/forecasts/history", () => filters.query(["league", "page"]));
const period = ref<"validation" | "holdout">("holdout");
const score = computed(() => data.value?.report[period.value]);
const models = [{ key: "reference", label: "Référence historique" }, { key: "elo", label: "Elo simple" },
  { key: "improved", label: "Elo et forme · Modèle RiftData" }] as const;
const decimals = (value: number | null) => value === null ? "—" : value.toFixed(4).replace(".", ",");
</script>

<template>
  <DataState v-if="error" error message="Impossible de charger l’historique des prédictions." @retry="refresh()" />
  <DataState v-else-if="pending" loading message="Chargement de l’historique…" />
  <template v-else-if="data && score">
    <section>
      <div class="section-heading"><h2>Évaluation rétrospective</h2>
        <label class="field"><span>Période</span><select v-model="period" class="filter-input">
          <option value="holdout">Test · 2026</option><option value="validation">Validation · 2025</option>
        </select></label>
      </div>
      <div class="split-grid">
        <div class="surface">
          <p class="caption">Toutes compétitions évaluées · {{ score.improved.n }} séries couvertes sur {{ score.eligible }} éligibles.
            Brier et log loss mesurent l’erreur des probabilités. Des valeurs plus basses indiquent de meilleures prédictions.</p>
          <div class="table-wrap" tabindex="0" aria-label="Résultats des modèles">
            <table class="data-table">
              <thead><tr><th scope="col">Modèle</th><th scope="col">Brier</th><th scope="col">Log loss</th></tr></thead>
              <tbody><tr v-for="model in models" :key="model.key">
                <th scope="row">{{ model.label }}</th><td>{{ decimals(score[model.key].brier) }}</td><td>{{ decimals(score[model.key].logLoss) }}</td>
              </tr></tbody>
            </table>
          </div>
          <p class="caption">Le modèle estime la victoire au niveau de la série. Il utilise les résultats connus avant le match et tient compte de la forme récente face aux adversaires.</p>
        </div>
        <CalibrationPlot :bins="score.improved.calibration" />
      </div>
    </section>
    <section>
      <div class="section-heading"><h2>Prédictions publiées</h2><span class="caption">{{ data.published.n }} séries terminées</span></div>
      <DataState v-if="!data.data.length" message="Aucune prédiction publiée et terminée dans ce périmètre." />
      <template v-else>
        <p class="caption">Brier {{ decimals(data.published.brier) }} · Log loss {{ decimals(data.published.logLoss) }}</p>
        <div class="table-wrap" tabindex="0" aria-label="Prédictions publiées">
          <table class="data-table">
            <thead><tr><th scope="col">Série</th><th scope="col">Calculée le</th><th scope="col">Probabilités</th><th scope="col">Vainqueur</th></tr></thead>
            <tbody><tr v-for="row in data.data" :key="row.match.id">
              <th scope="row"><NuxtLink :to="{ path: fixturePath(row.match.id), query: { tab: 'prediction' } }">{{ row.match.opponents.map((team) => team.name).join(" vs ") }}</NuxtLink></th>
              <td>{{ row.forecast.calculatedAt ? dateLabel(row.forecast.calculatedAt, true) : "—" }}</td>
              <td>{{ row.forecast.display?.map((value) => `${formatNumber(value)} %`).join(" / ") ?? "—" }}</td>
              <td>{{ row.match.opponents[row.result === 1 ? 0 : 1]?.name }}</td>
            </tr></tbody>
          </table>
        </div>
        <PaginationBar :pagination="data.pagination" />
      </template>
    </section>
  </template>
</template>
