<script setup lang="ts">
import type { Api, League } from "~/api/esports";
import { entityPath } from "~/utils/esports";

const { data, pending, error, refresh } = await useEsports<Api<League[]>>("/leagues");
const groups = [{ kind: "regional", label: "Ligues régionales" }, { kind: "international", label: "Tournois internationaux" }];
useSeoMeta({
  title: "Ligues et tournois LoL Esports : LEC, LCK, LPL et Worlds | RiftData",
  description: "Explorez les ligues et tournois de League of Legends : LEC, LCK, LPL, LCS, CBLOL, LCP, Worlds, MSI et First Stand. Retrouvez leurs calendriers, scores et statistiques.",
});
</script>

<template>
  <div class="esports-page">
    <header class="page-heading"><h1>Ligues et compétitions</h1></header>
    <DataState v-if="error" error message="Les ligues sont momentanément indisponibles." @retry="refresh()" />
    <DataState v-else-if="pending" loading message="Chargement des ligues…" />
    <section v-for="group in groups.filter((item) => data?.data.some((league) => league.kind === item.kind))" :key="group.kind">
      <div class="section-heading"><h2>{{ group.label }}</h2></div>
      <div class="tiles">
        <NuxtLink v-for="league in data?.data.filter((entry) => entry.kind === group.kind)" :key="league.code"
          class="surface surface-link league-tile" :to="entityPath('league', league.code)">
          <LeagueMark v-bind="league" :size="49" />
          <div><h3>{{ league.label }}</h3><span class="caption">{{ league.location }}</span></div>
          <span aria-hidden="true" class="quiet">↗</span>
          <p>{{ league.name }}</p>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.league-tile { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px 12px; }
.league-tile h3 { margin: 0; font-size: 1.3rem; }
.league-tile p { grid-column: 1/-1; margin: 0; font-size: .83rem; color: var(--text-secondary); }
</style>
