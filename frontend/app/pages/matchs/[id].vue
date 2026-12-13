<script setup lang="ts">
import type { Api, MatchDetail } from "~/api/esports";
import { entityPath, metricValue, roleLabels } from "~/utils/esports";

const route = useRoute();
const filters = useEsportsFilters();
const id = computed(() => String(route.params.id));
const tabs = [{ value: "overview", label: "Aperçu" }, { value: "prediction", label: "Prédiction" },
  { value: "stats", label: "Statistiques" }, { value: "games", label: "Parties" }];
const active = computed(() => tabs.find((tab) => tab.value === filters.value("tab"))?.value ?? "overview");
const { data, pending, error, refresh } = await useEsports<Api<MatchDetail>>(() => `/matches/${encodeURIComponent(id.value)}`);
const match = computed(() => data.value?.data);
useMatchUpdates(() => match.value?.state !== "finished" && refresh());
const title = computed(() => match.value?.opponents.map((team) => team.name).join(" vs ") ?? "Match");
const statColumns = [
  { key: "kills", label: "Kills" }, { key: "deaths", label: "Morts" }, { key: "assists", label: "Assists" },
  { key: "gold", label: "Or" }, { key: "towers", label: "Tours" }, { key: "dragons", label: "Dragons" }, { key: "barons", label: "Barons" },
] as const;
useSeoMeta({
  title: () => `${title.value}${match.value ? ` (${match.value.leagueLabel} LoL)` : " LoL"} : score et stats | RiftData`,
  description: () => match.value
    ? `Fiche de ${title.value} en ${match.value.leagueLabel} sur League of Legends. Retrouvez les compositions, les confrontations et les statistiques disponibles de la série.`
    : "Consultez les séries professionnelles de League of Legends sur RiftData.",
});
</script>

<template>
  <div class="esports-page match-page">
    <NuxtLink class="text-link match-back" to="/matchs">← Calendrier des matchs</NuxtLink>
    <DataState v-if="error" error message="Impossible de charger ce match." @retry="refresh()" />
    <DataState v-else-if="pending && !match" loading message="Chargement du match…" />
    <template v-else-if="match">
      <MatchScoreboard :match="match" />
      <nav class="tab-row" aria-label="Sections du match">
        <NuxtLink v-for="tab in tabs" :key="tab.value" :aria-current="active === tab.value ? 'true' : undefined"
          :to="filters.to({ tab: tab.value === 'overview' ? undefined : tab.value })">{{ tab.label }}</NuxtLink>
      </nav>
      <section v-if="active === 'overview'">
        <div class="section-heading"><h2>Compositions</h2><NuxtLink class="text-link" :to="filters.to({ tab: 'prediction' })">Prédiction et forme →</NuxtLink></div>
        <div class="split-grid">
          <div v-for="(team, index) in match.opponents" :key="index" class="surface">
            <h3 class="lineup-team">{{ team.name }}</h3>
            <ul v-if="match.lineups[index]?.length" class="inline-list lineup">
              <li v-for="player in match.lineups[index]" :key="player.key"><NuxtLink :to="entityPath('player', player.key)">{{ player.name }}</NuxtLink>
                <span class="caption">{{ player.role ? roleLabels[player.role] : "Rôle à renseigner" }}</span></li>
            </ul>
            <p v-else class="caption">Composition indisponible.</p>
          </div>
        </div>
      </section>
      <template v-else-if="active === 'prediction'">
        <MatchPrediction :match="match" />
        <CommunityVotes :match="match" />
      </template>
      <section v-else-if="active === 'stats'">
        <div class="section-heading"><h2>Statistiques par partie</h2></div>
        <div v-if="match.games.length" class="table-wrap" tabindex="0" aria-label="Statistiques par partie">
          <table class="data-table">
            <thead><tr><th scope="col">Partie</th><th scope="col">Équipe</th><th v-for="column in statColumns" :key="column.key" scope="col">{{ column.label }}</th></tr></thead>
            <tbody v-for="game in match.games" :key="game.number">
              <tr v-for="(side, index) in game.sides" :key="index">
                <td>Partie {{ game.number }}</td><th scope="row">{{ match.opponents[index]?.name }}</th>
                <td v-for="column in statColumns" :key="column.key" class="font-mono">{{ side[column.key] ?? "—" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <DataState v-else :message="match.state === 'finished' ? 'Aucune statistique par partie dans la source.' : 'Les statistiques apparaîtront lorsque des parties seront renseignées.'" />
      </section>
      <section v-else-if="active === 'games'" class="games">
        <div class="section-heading"><h2>Parties de la série</h2></div>
        <DataState v-if="!match.games.length" :message="match.state === 'finished' ? 'Le détail des parties est indisponible.' : 'Aucune partie publiée pour le moment.'" />
        <details v-for="(game, index) in match.games" :key="game.number" class="surface" :open="index === 0 || undefined">
          <summary>
            <strong>Partie {{ game.number }}</strong>
            <span v-if="game.winner"> · {{ match.opponents[Number(game.winner) - 1]?.name }} gagne</span>
            <span v-if="game.duration"> · {{ metricValue(game.duration, "seconds") }}</span>
            <span v-if="game.patch"> · Patch {{ game.patch }}</span>
          </summary>
          <a v-if="game.vod" :href="game.vod" target="_blank" rel="noopener noreferrer" class="text-link">Replay ↗</a>
          <div class="split-grid game-sides">
            <div v-for="(side, team) in game.sides" :key="team">
              <h3>{{ match.opponents[team]?.name }}<span v-if="side.side" class="caption"> · {{ side.side === "blue" ? "Bleu" : "Rouge" }}</span></h3>
              <ul v-if="side.players.length" class="inline-list lineup">
                <li v-for="player in side.players" :key="player.key"><NuxtLink :to="entityPath('player', player.key)">{{ player.name }}</NuxtLink>
                  <span class="caption">{{ player.champion ?? "Champion indisponible" }}</span></li>
              </ul>
              <p v-else-if="side.champions.length" class="caption">{{ side.champions.join(" · ") }}</p>
              <p v-else class="caption">Draft indisponible.</p>
            </div>
          </div>
        </details>
      </section>
      <CommunityVotes v-if="active === 'overview'" :match="match" />
    </template>
  </div>
</template>

<style scoped>
.match-page { gap: clamp(15px, 2vw, 23px); }
.match-back { justify-self: start; }
.lineup-team { margin-bottom: 8px; font-size: 1.32rem; text-transform: uppercase; }
.lineup { gap: 0; }
.lineup li { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 6px 0; border-top: 1px solid var(--border-subtle); }
.games { display: grid; gap: 9px; }
.games summary { cursor: pointer; margin-bottom: 5px; }
.games summary span { color: var(--text-secondary); font-size: .84rem; }
.game-sides { margin-top: 10px; }
.game-sides h3 { margin-bottom: 8px; }
</style>
