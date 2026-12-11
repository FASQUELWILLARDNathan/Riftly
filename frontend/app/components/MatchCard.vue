<script setup lang="ts">
import type { Fixture } from "~/api/esports";
import { dayLabel, fixturePath, fixtureScore, fixtureTime, states } from "~/utils/esports";

const props = defineProps<{ match: Fixture; showMedia?: boolean; showDate?: boolean }>();
const score = computed(() => fixtureScore(props.match));
const links = computed(() => props.match.state === "finished" && props.match.vods?.length
  ? props.match.vods : props.match.streams?.length ? props.match.streams : props.match.vods);
</script>

<template>
  <article class="match-row" :class="match.state">
    <NuxtLink class="card-link" :to="fixturePath(match.id)">
      <div class="match-meta">
        <span class="league">{{ match.league === 'other' ? match.tournament ?? match.leagueLabel : match.leagueLabel }}</span>
        <span v-if="match.phaseLabel || match.section" class="meta-detail">{{ match.phaseLabel || match.section }}</span>
      </div>
      <div class="matchup">
        <div v-for="(team, index) in match.opponents" :key="index" class="row-team"
          :class="{ 'second-team': index === 1, winner: Number(match.winner) === index + 1 }" :title="team.name">
          <TeamLogo :name="team.name" :logourl="team.logourl" :logodarkurl="team.logodarkurl"
            :textlesslogourl="team.textlesslogourl" :textlesslogodarkurl="team.textlesslogodarkurl" :size="26" />
          <span>{{ team.name }}</span>
        </div>
        <span v-if="score" class="row-score font-mono">{{ score[0] }}<span>–</span>{{ score[1] }}</span>
        <span v-else class="row-score pending-score">vs</span>
      </div>
      <div class="card-status" :class="{ 'with-date': showDate && match.day }">
        <span class="match-status" :class="match.state">{{ states[match.state] }}</span>
        <time v-if="showDate && match.day" class="match-date font-mono" :datetime="match.day">{{ dayLabel(match.day, true) }}</time>
        <span class="time font-mono"><span v-if="match.bestOf">BO{{ match.bestOf }} · </span>
          <time v-if="match.date && match.datePrecision !== 'day'" :datetime="match.date">{{ match.datePrecision === "indicative" ? "≈ " : "" }}{{ fixtureTime(match) }}</time>
          <span v-else>{{ fixtureTime(match) }}</span>
        </span>
      </div>
    </NuxtLink>
    <div v-if="showMedia && links?.length" class="media">
      <a v-for="link in links" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }} ↗</a>
    </div>
  </article>
</template>

<style scoped>
.match-row { min-width: 0; container-type: inline-size; border-bottom: 1px solid var(--border-subtle); background: var(--bg-surface); transition: background var(--transition-fast); }
.match-row:hover, .match-row:focus-within { background: var(--bg-hover); }
.card-link { display: grid; grid-template-columns: minmax(66px, .70fr) minmax(155px, 2.5fr) minmax(105px, .72fr); min-height: 53px; align-items: center; gap: 11px; padding: 7px 12px; }
.card-link:focus-visible { outline-offset: -2px; }
.match-meta, .card-status { min-width: 0; display: grid; gap: 3px; }
.league { color: var(--text-primary); font: 700 .98rem/1 var(--font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta-detail { color: var(--text-secondary); font-size: .69rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.matchup { display: grid; grid-template-columns: minmax(0, 1fr) 59px minmax(0, 1fr); align-items: center; gap: clamp(5px, 1vw, 11px); }
.row-team { min-width: 0; display: flex; align-items: center; gap: 7px; color: var(--text-secondary); font-size: .82rem; }
.second-team { grid-column: 3; text-align: right; justify-content: flex-start; flex-direction: row-reverse; }
.row-team span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-team.winner, .match-row:not(.finished) .row-team { color: var(--text-primary); font-weight: 700; }
.row-score { grid-column: 2; grid-row: 1; text-align: center; white-space: nowrap; font-size: .93rem; font-weight: 700; color: var(--text-primary); }
.row-score span { margin-inline: 3px; color: var(--text-tertiary); }
.pending-score { color: var(--text-tertiary); font: 500 .73rem/1 var(--font-mono); text-transform: uppercase; }
.card-status { text-align: right; justify-items: end; }
.card-status .match-status, .match-date, .time { font-size: .66rem; }
.match-date, .time { color: var(--text-secondary); }
.media { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 0 12px 8px; }
.media a { color: var(--accent-strong); font-size: .72rem; }
.media a:hover { text-decoration: underline; }
@container (max-width: 510px) {
  .card-link { grid-template-columns: minmax(68px, 1fr) minmax(120px, 1fr); min-height: 68px; gap: 5px 8px; padding-inline: 9px; }
  .card-status { grid-column: 2; grid-row: 1; display: flex; align-items: baseline; justify-content: flex-end; gap: 7px; }
  .card-status.with-date { flex-wrap: wrap; row-gap: 3px; }
  .matchup { grid-row: 2; grid-column: 1/-1; }
  .meta-detail { display: none; }
}
@container (max-width: 295px) { .card-status .match-status { font-size: .61rem; } .matchup { grid-template-columns: minmax(0, 1fr) 45px minmax(0, 1fr); } }
</style>
