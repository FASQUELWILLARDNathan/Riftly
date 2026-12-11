<script setup lang="ts">
import type { BracketMatch } from "~/api/esports";
import { dayLabel, fixturePath, fixtureScore, fixtureTime, states } from "~/utils/esports";

const props = defineProps<{ match: BracketMatch }>();
const emit = defineEmits<{ highlight: [team: string | null] }>();
const score = computed(() => fixtureScore(props.match));
const date = computed(() => {
  const { match } = props;
  if (!match.day) {
    const label = match.state === "finished" ? "" : "Date à confirmer";
    return { label, title: label };
  }
  const title = dayLabel(match.day, true);
  if (match.state === "finished" || match.datePrecision === "day") return { label: title, title };
  const time = `${match.datePrecision === "indicative" ? "≈ " : ""}${fixtureTime(match)}`;
  const [, month, day] = match.day.split("-");
  return { label: `${day}/${month} · ${time}`, title: `${title} · ${time}` };
});
</script>

<template>
  <NuxtLink class="bracket-card" :class="[{ final: match.placement === 'final' }, match.state]"
    :to="fixturePath(match.id)" :prefetch="false" @pointerleave="emit('highlight', null)">
    <span class="visually-hidden">{{ match.label }}</span>
    <span class="card-meta">
      <span class="match-status" :class="match.state">{{ match.state === 'live' ? 'LIVE' : states[match.state] }}</span>
      <time v-if="date.label && match.date" :title="date.title" :datetime="match.datePrecision === 'day' ? match.day ?? match.date : match.date">{{ date.label }}</time>
      <span v-else-if="date.label">{{ date.label }}</span>
      <span v-if="match.bestOf" class="best-of">BO{{ match.bestOf }}</span>
    </span>
    <div v-for="(team, index) in match.opponents" :key="index" class="card-team"
      :class="{ winner: match.state === 'finished' && Number(match.winner) === index + 1,
        loser: match.state === 'finished' && match.winner && Number(match.winner) !== index + 1 }"
      @pointerenter="$event.pointerType === 'mouse' && emit('highlight', team.key)">
      <TeamLogo v-if="team.key" :name="team.name" :logourl="team.logourl" :logodarkurl="team.logodarkurl"
        :textlesslogourl="team.textlesslogourl" :textlesslogodarkurl="team.textlesslogodarkurl" :size="22">
        <template #placeholder>–</template>
      </TeamLogo>
      <span v-else class="empty-team" aria-hidden="true">{{ match.byeSlots.includes(index) ? '–' : '?' }}</span>
      <span class="name" :title="team.name">{{ match.byeSlots.includes(index) ? 'Exempt (BYE)' : team.key ? team.name : 'À déterminer' }}</span>
      <span v-if="match.state === 'finished' && Number(match.winner) === index + 1" class="visually-hidden">Vainqueur</span>
      <span class="score font-mono" :aria-hidden="!score">{{ score?.[index] ?? '–' }}</span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.bracket-card {
  display: grid;
  grid-template-rows: 29px 30px 30px;
  block-size: 92px;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  box-shadow: var(--shadow-card);
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.bracket-card:hover, .bracket-card:focus-visible { background: var(--bg-hover); border-color: var(--accent-strong); }
.bracket-card.final { border-color: var(--accent); }
.bracket-card.live { border-color: var(--esports-live); }
.card-meta, .card-team { display: flex; align-items: center; gap: 6px; min-width: 0; padding-inline: 8px; }
.card-meta {
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface-raised);
  color: var(--text-secondary);
  font: 500 .59rem/1.1 var(--font-mono);
  white-space: nowrap;
}
.card-meta .match-status { font-size: inherit; }
.card-meta time { overflow: hidden; text-overflow: ellipsis; }
.best-of { margin-inline-start: auto; }
.card-team + .card-team { border-top: 1px solid var(--border-subtle); }
.card-team { color: var(--text-primary); font-size: .79rem; }
.card-team.winner { background: color-mix(in srgb, var(--accent) 12%, var(--bg-surface)); font-weight: 700; }
.card-team.loser { color: var(--text-secondary); }
.card-team .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.score { color: var(--text-primary); font-weight: 700; font-size: .83rem; }
.score[aria-hidden="true"] { color: var(--text-tertiary); }
.empty-team { flex: none; display: grid; place-items: center; width: 22px; height: 22px; background: var(--bg-surface-raised); color: var(--text-secondary); }
</style>
