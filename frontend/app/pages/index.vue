<script setup lang="ts">
import type { Api, Dashboard } from "~/api/esports";
import { dayLabel, entityPath } from "~/utils/esports";
import { canonicalUrl } from "#shared/utils/seo";

const { data, status, error, refresh } = await useEsports<Api<Dashboard>>("/home");
useMatchUpdates(refresh);
const home = computed(() => data.value?.data);
const featured = computed(() => {
  const agenda = home.value;
  return agenda?.live[0] ?? agenda?.today.matches.find((match) => match.state === "upcoming")
    ?? agenda?.next[0]?.matches[0] ?? agenda?.results[0]?.matches[0];
});
const otherLive = computed(() => home.value?.live.filter((match) => match.id !== featured.value?.id) ?? []);
const dateLink = (day: string, state: string) => ({ path: "/matchs", query: { from: day, to: day, status: state } });

useSeoMeta({
  title: "LoL Esports : calendrier, résultats et statistiques | RiftData",
  description: "Suivez les matchs professionnels de League of Legends : horaires, résultats, statistiques et pronostics pour le LEC, le LCK, le LPL, les Worlds, le MSI et le First Stand.",
});
useHead({
  script: [{ type: "application/ld+json", textContent: JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "RiftData",
    url: canonicalUrl("/"),
    inLanguage: "fr",
  }) }],
});
</script>

<template>
  <div class="esports-page front-page">
    <header class="front-heading page-heading">
      <h1>LoL <span>Esport</span></h1>
      <div class="front-controls">
        <time v-if="home" :datetime="home.today.day" class="front-date font-mono">{{ dayLabel(home.today.day) }}</time>
        <NuxtLink class="btn-primary calendar-link" to="/matchs">Calendrier <span aria-hidden="true">→</span></NuxtLink>
      </div>
    </header>
    <p class="caption">Le calendrier de League of Legends esport, des ligues régionales aux tournois internationaux. Consultez les scores, les statistiques et les <NuxtLink class="text-link" to="/predictions">pronostics des matchs LoL</NuxtLink>.</p>

    <DataState v-if="error" error message="L’agenda est momentanément indisponible." @retry="refresh()" />
    <DataState v-else-if="status === 'pending' && !home" loading message="Chargement de l’agenda…" />
    <template v-else-if="home">
      <MatchScoreboard v-if="featured" :match="featured" featured />

      <div class="front-content">
        <section class="front-agenda" aria-labelledby="schedule-heading">
          <div class="section-heading front-section-head">
            <h2 id="schedule-heading">Agenda</h2>
            <span class="caption font-mono">{{ home.timezone }}</span>
          </div>
          <div v-if="otherLive.length" class="other-live">
            <div class="section-heading"><h3 class="match-status live">En direct</h3><NuxtLink class="text-link" to="/matchs?status=live">Voir les directs →</NuxtLink></div>
            <div class="fixture-list"><MatchCard v-for="match in otherLive" :key="match.id" :match="match" /></div>
          </div>
          <DayFixtures :day="home.today" title="Aujourd’hui" link>
            <div class="empty-today">
              <span>Aucun match au programme aujourd’hui.</span>
              <NuxtLink v-if="home.next[0]" class="text-link" :to="dateLink(home.next[0].day, 'upcoming')">
                {{ dayLabel(home.next[0].day) }} →
              </NuxtLink>
              <span v-else class="caption">La prochaine date n’est pas encore renseignée.</span>
            </div>
          </DayFixtures>
          <div v-if="home.next.length" class="front-days">
            <DayFixtures v-for="day in home.next" :key="day.day" :day="day" status="upcoming" link />
          </div>
        </section>

        <aside class="front-leagues" aria-labelledby="leagues-heading">
          <div class="section-heading front-section-head">
            <h2 id="leagues-heading">Ligues</h2>
            <NuxtLink class="text-link" to="/ligues">Index →</NuxtLink>
          </div>
          <ul class="league-shortcuts">
            <li v-for="league in home.leagues" :key="league.code">
              <NuxtLink :to="entityPath('league', league.code)" :aria-label="league.label">
                <LeagueMark v-bind="league" :size="29" />
                <strong>{{ league.label }}</strong>
                <small>{{ league.location }}</small>
                <span class="league-arrow" aria-hidden="true">↗</span>
              </NuxtLink>
            </li>
          </ul>
        </aside>

        <section class="front-recent" aria-labelledby="recent-heading">
          <div class="section-heading front-section-head">
            <h2 id="recent-heading">Résultats récents</h2>
            <NuxtLink class="text-link" to="/matchs?status=finished">Tous les résultats →</NuxtLink>
          </div>
          <div v-if="home.results.length" class="front-days">
            <DayFixtures v-for="day in home.results" :key="day.day" :day="day" status="finished" link />
          </div>
          <DataState v-else message="Aucun résultat daté dans les données." />
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.front-page { gap: clamp(16px, 2.3vw, 29px); }
.front-heading, .front-controls { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.front-heading h1 { margin: 0; font-size: clamp(2.8rem, 6vw, 5.2rem); }
.front-heading h1 span { color: var(--accent-strong); }
.front-controls { gap: clamp(8px, 2vw, 20px); align-items: center; }
.front-date { color: var(--text-secondary); font-size: .73rem; text-transform: uppercase; }
.calendar-link { flex: none; }
.front-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(220px, 24%, 315px);
  grid-template-areas: "agenda leagues" "recent leagues";
  align-items: start;
  gap: 25px clamp(19px, 3vw, 40px);
  min-width: 0;
}
.front-agenda { grid-area: agenda; min-width: 0; }
.front-recent { grid-area: recent; min-width: 0; }
.front-leagues { grid-area: leagues; min-width: 0; }
.front-section-head { padding-bottom: 9px; border-bottom: 1px solid var(--border-strong); }
.front-section-head h2 { display: flex; align-items: center; gap: .38em; text-transform: uppercase; letter-spacing: .025em; }
.front-section-head h2::before { content: ""; inline-size: .21em; aspect-ratio: 1; background: var(--accent); border-radius: 50%; }
.front-section-head .caption { line-height: 1.15; font-size: .69rem; }
.front-days { display: grid; gap: 17px; }
.front-agenda > .front-days, .other-live { margin-top: 15px; }
.other-live { margin-bottom: 15px; }
.empty-today { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 14px; padding: 10px 0; border-top: 1px solid var(--border-subtle); border-bottom: 1px solid var(--border-subtle); font-size: .85rem; }
.league-shortcuts { list-style: none; margin: 0; padding: 0; }
.league-shortcuts a { display: grid; grid-template-columns: minmax(78px, .75fr) minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--border-subtle); }
.league-shortcuts a:hover { color: var(--accent-strong); }
.league-shortcuts .league-mark { display: none; }
.league-shortcuts strong { font: 700 1.16rem/1 var(--font-display); }
.league-shortcuts small { color: var(--text-secondary); font-size: .69rem; }
.league-arrow { color: var(--text-tertiary); font: 500 .72rem/1 var(--font-mono); }
@media (max-width: 780px) {
  .front-content { grid-template-columns: minmax(0, 1fr); grid-template-areas: "leagues" "agenda" "recent"; gap: 19px; }
  .front-leagues { display: flex; align-items: center; gap: 9px; min-width: 0; }
  .front-leagues .front-section-head { flex: 0 0 auto; margin: 0; border: 0; padding: 0; }
  .front-leagues h2 { font-size: 1.32rem; }
  .front-leagues .front-section-head .text-link, .league-shortcuts strong, .league-shortcuts small, .league-arrow { display: none; }
  .league-shortcuts { display: flex; gap: 5px; overflow-x: auto; padding: 3px 4px 4px; }
  .league-shortcuts a { padding: 0; border: 0; display: block; }
  .league-shortcuts .league-mark { display: inline-grid; }
}
@media (max-width: 500px) { .front-date { display: none; } }
</style>
