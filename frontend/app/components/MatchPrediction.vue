<script setup lang="ts">
import type { Api, Forecast, MatchDetail } from "~/api/esports";
import { dateLabel, entityPath, fixturePath, roleLabels } from "~/utils/esports";

const props = defineProps<{ match: MatchDetail }>();
const { data, pending, error, refresh } = await useEsports<Api<Forecast>>(() => `/forecasts/${encodeURIComponent(props.match.id)}`);
const results = { win: "Victoire", loss: "Défaite", draw: "Nul" };
</script>

<template>
  <div class="prediction-content">
    <DataState v-if="error" error message="L’estimation est momentanément indisponible." @retry="refresh()" />
    <DataState v-else-if="pending" loading message="Chargement de l’estimation…" />
    <ProbabilityCard v-else-if="data" :match="match" :forecast="data.data" />
    <section>
      <div class="section-heading"><h2>Confrontations directes</h2></div>
      <div v-if="match.headToHead.length" class="fixture-list">
        <MatchCard v-for="series in match.headToHead.slice(0, 5)" :key="series.id" :match="series" />
      </div>
      <DataState v-else message="Aucune confrontation directe connue avant cette série." />
    </section>
    <div class="split-grid">
      <section v-for="(team, side) in match.opponents" :key="side" class="surface">
        <h2>Forme de {{ team.name }}</h2>
        <ul v-if="match.form[side]?.length" class="inline-list form">
          <li v-for="series in match.form[side]?.slice(0, 5)" :key="series.id">
            <NuxtLink :to="fixturePath(series.id)">{{ series.opponents.find((opponent) => opponent.key !== team.key)?.name ?? "Série" }}</NuxtLink>
            <span class="caption">{{ series.result ? results[series.result] : "Résultat indisponible" }}</span>
          </li>
        </ul>
        <p v-else class="caption">Aucun résultat antérieur disponible.</p>
      </section>
    </div>
    <section>
      <div class="section-heading"><h2>Dernières compositions avant le match</h2></div>
      <div class="split-grid">
        <section v-for="(team, side) in match.opponents" :key="side" class="surface">
          <h3>{{ team.name }}</h3>
          <template v-if="match.previousLineups[side]">
            <p class="caption">Composition observée<template v-if="match.previousLineups[side]?.date"> · {{ dateLabel(match.previousLineups[side]!.date!) }}</template></p>
            <ul class="inline-list form">
              <li v-for="person in match.previousLineups[side]?.players" :key="person.key">
                <NuxtLink :to="entityPath('player', person.key)">{{ person.name }}</NuxtLink><span class="caption">{{ person.role ? roleLabels[person.role] : "—" }}</span>
              </li>
            </ul>
          </template>
          <p v-else class="caption">Aucune composition antérieure disponible.</p>
        </section>
      </div>
    </section>
  </div>
</template>

<style scoped>
.prediction-content { display: grid; min-width: 0; gap: 19px; }
.form li { display: flex; justify-content: space-between; gap: 9px; }
</style>
