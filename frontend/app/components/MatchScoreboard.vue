<script setup lang="ts">
import type { Fixture } from "~/api/esports";
import { dateLabel, entityPath, fixturePath, fixtureScore, fixtureTime, states } from "~/utils/esports";

const props = defineProps<{ match: Fixture; featured?: boolean }>();
const inLeagueDirectory = new Set(["lec", "lpl", "lck", "lcs", "cblol", "lcp", "worlds", "msi", "first-stand"]);
const score = computed(() => fixtureScore(props.match));
const title = computed(() => props.match.opponents.map((team) => team.name).join(" – "));
const teams = computed(() => props.match.opponents.map(({ name, key, logourl, logodarkurl, textlesslogourl, textlesslogodarkurl }) => ({
  key, name, logos: { name, logourl, logodarkurl, textlesslogourl, textlesslogodarkurl },
})));
const status = computed(() => {
  if (!props.featured) return states[props.match.state];
  if (props.match.state === "finished") return "Dernier résultat";
  if (props.match.state === "upcoming") return "Prochain match";
  return states[props.match.state];
});
const showKickoff = computed(() => props.match.state === "upcoming" && props.match.date && props.match.datePrecision !== "day");
const competition = computed(() => {
  const { league, leagueLabel, tournament } = props.match;
  const prefix = `${leagueLabel} `;
  return tournament && inLeagueDirectory.has(league) && tournament.startsWith(prefix)
    ? tournament.slice(prefix.length)
    : tournament ?? leagueLabel;
});
const media = computed(() => [
  ...(props.match.state === "finished" ? [] : props.match.streams ?? []),
  ...(props.match.vods ?? []),
]);
</script>

<template>
  <section class="scoreboard" :class="{ featured, live: match.state === 'live' }">
    <component :is="featured ? 'h2' : 'h1'" class="visually-hidden">{{ title }}</component>
    <header class="scoreboard-strip">
      <div class="competition">
        <NuxtLink v-if="!featured && inLeagueDirectory.has(match.league)" class="league-code" :to="entityPath('league', match.league)">
          {{ match.leagueLabel }}
        </NuxtLink>
        <span v-else-if="inLeagueDirectory.has(match.league)" class="league-code">{{ match.leagueLabel }}</span>
        <span class="competition-name">{{ competition }}</span>
      </div>
      <span class="match-status" :class="match.state">{{ status }}</span>
    </header>

    <div class="scoreboard-stage">
      <div v-for="(team, index) in teams" :key="index" class="scoreboard-team" :class="{ 'second-team': index === 1 }">
        <TeamLogo v-bind="team.logos" :size="112" eager />
        <NuxtLink v-if="!featured && team.key" class="team-name font-display" :to="entityPath('team', team.key)">{{ team.name }}</NuxtLink>
        <span v-else class="team-name font-display">{{ team.name }}</span>
      </div>
      <div class="score-panel">
        <span class="score-signal" aria-hidden="true"><i></i></span>
        <div v-if="score" class="series-score font-display" :aria-label="`Score de la série ${score[0]} à ${score[1]}`">
          <strong>{{ score[0] }}</strong><span aria-hidden="true">–</span><strong>{{ score[1] }}</strong>
        </div>
        <time v-else-if="showKickoff" class="series-time font-display" :datetime="match.date ?? undefined">{{ fixtureTime(match) }}</time>
        <span v-else class="score-unknown">{{ match.state === 'finished' ? 'Score indisponible' : fixtureTime(match) }}</span>
        <span v-if="match.bestOf" class="series-format">BO{{ match.bestOf }}</span>
      </div>
    </div>

    <footer class="scoreboard-foot">
      <div class="match-facts">
        <time v-if="match.date" :datetime="match.date">
          {{ dateLabel(match.date, match.datePrecision !== 'day' && !showKickoff) }}<template v-if="match.datePrecision !== 'day'"> · Paris</template><template v-if="match.datePrecision === 'indicative'"> · Horaire indicatif</template>
        </time>
        <span v-else>Date à confirmer</span>
        <span v-if="match.phaseLabel || match.section">{{ match.phaseLabel || match.section }}</span>
        <span v-if="!featured && match.section && match.section !== match.phaseLabel">{{ match.section }}</span>
        <span v-if="match.walkover">Forfait</span>
        <span v-else-if="match.drawn">Match nul</span>
      </div>
      <NuxtLink v-if="featured" class="text-link sheet-link" :to="fixturePath(match.id)">Fiche du match <span aria-hidden="true">↗</span></NuxtLink>
      <div v-else-if="media.length" class="match-media">
        <a v-for="link in media" :key="link.url" class="text-link sheet-link" :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }} ↗</a>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.scoreboard { min-width: 0; background: var(--bg-surface); border: 1px solid var(--border-strong); }
.scoreboard.featured .scoreboard-strip { border-inline-start: 3px solid var(--accent); }
.scoreboard.live { border-top: 2px solid var(--esports-live); }
.scoreboard-strip, .scoreboard-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
  padding: 10px clamp(13px, 2.4vw, 25px);
}
.scoreboard-strip { background: var(--bg-surface-raised); border-bottom: 1px solid var(--border-subtle); }
.scoreboard-strip .match-status { flex: 0 0 auto; text-align: right; text-transform: uppercase; }
.competition { min-width: 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 9px; }
.league-code { font: 500 .75rem/1.3 var(--font-mono); color: var(--accent-strong); }
.competition-name { font: 700 1.24rem/1.1 var(--font-display); color: var(--text-primary); }
.scoreboard-stage {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(145px, 22%, 252px) minmax(0, 1fr);
  gap: clamp(8px, 2vw, 28px);
  align-items: stretch;
  padding: clamp(16px, 3vw, 28px) clamp(8px, 3vw, 36px);
}
.scoreboard-stage::before, .scoreboard-stage::after {
  content: "";
  position: absolute;
  z-index: -1;
  inset-block: 0;
  inline-size: 30%;
  background: var(--bg-surface-raised);
  clip-path: polygon(0 0, 84% 0, 62% 20%, 43% 13%, 30% 42%, 53% 73%, 64% 100%, 0 100%);
  pointer-events: none;
}
.scoreboard-stage::before { left: 0; }
.scoreboard-stage::after { right: 0; transform: scaleX(-1); }
.scoreboard-team { display: grid; justify-items: center; align-content: center; min-width: 0; gap: 9px; text-align: center; grid-column: 1; grid-row: 1; }
.scoreboard-team.second-team { grid-column: 3; }
.team-name {
  color: var(--text-primary);
  font-size: clamp(1.65rem, 3.4vw, 3.05rem);
  line-height: .96;
  overflow-wrap: anywhere;
  text-wrap: balance;
  text-transform: uppercase;
}
a.team-name:hover { text-decoration: underline; text-decoration-color: var(--accent-strong); text-underline-offset: .11em; }
.score-panel {
  --score-shape: polygon(8% 0, 92% 0, 100% 11%, 100% 83%, 89% 100%, 11% 100%, 0 83%, 0 11%);
  grid-column: 2;
  grid-row: 1;
  position: relative;
  min-width: 0;
  min-height: 152px;
  display: grid;
  justify-items: center;
  align-content: center;
  isolation: isolate;
  gap: 10px;
  padding: 14px 8px 17px;
  color: var(--brand-panel-text);
  background: var(--brand-panel-edge);
  clip-path: var(--score-shape);
}
.score-panel::before {
  content: "";
  position: absolute;
  inset: 1px;
  z-index: -1;
  background: var(--brand-panel);
  clip-path: var(--score-shape);
}
.score-signal { display: flex; align-items: center; gap: 4px; color: var(--brand); }
.score-signal::before, .score-signal::after, .score-signal i {
  content: "";
  inline-size: 4px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
}
.score-signal i { inline-size: 7px; transform: translateY(-2px); }
.series-score, .series-time { position: relative; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; line-height: .8; }
.series-score { display: inline-flex; align-items: baseline; gap: .09em; font-size: clamp(3.2rem, 7.2vw, 6.7rem); letter-spacing: -.03em; }
.series-score strong { font-weight: inherit; }
.series-score span { font-size: .64em; }
.series-time { font-size: clamp(2.6rem, 5vw, 5.2rem); }
.series-format, .score-unknown { font: 500 .78rem/1.2 var(--font-mono); text-align: center; }
.series-format { color: var(--brand-panel-muted); border-top: 1px solid var(--brand-panel-edge); padding: 5px 7px 0; }
.scoreboard-foot { border-top: 1px solid var(--border-subtle); }
.match-facts, .match-media { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 11px; }
.match-facts { font: 500 .71rem/1.45 var(--font-mono); color: var(--text-secondary); }
.match-facts > * + *::before { content: "·"; padding-right: 9px; color: var(--text-tertiary); }
.sheet-link { flex: none; white-space: nowrap; }
@media (max-width: 650px) {
  .scoreboard-stage { grid-template-columns: minmax(0, 1fr) clamp(86px, 27%, 145px) minmax(0, 1fr); gap: 7px; padding-block: 15px; }
  .scoreboard-team { gap: 7px; }
  .scoreboard-team :deep(.team-logo) { inline-size: min(69px, 100%); }
  .team-name { font-size: clamp(1.27rem, 5.5vw, 2.2rem); }
  .score-panel { min-height: 119px; gap: 8px; padding: 12px 3px; }
  .series-score { font-size: clamp(2.9rem, 10.1vw, 4.5rem); }
  .series-time { font-size: clamp(2rem, 7.7vw, 3rem); }
  .series-format, .score-unknown { font-size: .65rem; }
  .scoreboard-strip .match-status { font-size: .62rem; }
  .scoreboard-foot { flex-wrap: wrap; }
}
</style>
