<script setup lang="ts">
import type { Definition, PlayerPerformance } from "~/api/esports";
import { metricValue } from "~/utils/esports";
import { scatterAxis } from "~/utils/scatter";

const props = defineProps<{
  players: PlayerPerformance["players"];
  horizontal?: Definition;
  vertical?: Definition;
  pending?: boolean;
}>();
const hovered = ref<string | null>(null);
const focused = ref<string | null>(null);
const pinned = ref<string | null>(null);
const dataset = computed(() => {
  if (!props.horizontal || !props.vertical) return null;
  const { horizontal, vertical } = props;
  const observations = props.players.flatMap((player) => {
    const x = player.metrics[horizontal.id];
    const y = player.metrics[vertical.id];
    return x?.value != null && y?.value != null ? [{ ...player, x: x.value, y: y.value, xGames: x.n, yGames: y.n }] : [];
  }).sort((a, b) => a.x - b.x || b.y - a.y || a.name.localeCompare(b.name, "fr-FR"));
  if (!observations.length) return null;

  const x = scatterAxis(observations.map((observation) => observation.x), horizontal.unit === "percent");
  const y = scatterAxis(observations.map((observation) => observation.y), vertical.unit === "percent");
  const points = observations.map((point) => ({ ...point, left: x.position(point.x), top: 100 - y.position(point.y) }));
  return { x, y, points: points.map((point) => ({
    ...point,
    showName: points.length <= 18 && !points.some((other) =>
      point.key !== other.key && Math.abs(point.left - other.left) < 26 && Math.abs(point.top - other.top) < 6),
  })) };
});

const active = computed(() => dataset.value?.points.find((point) => point.key === (hovered.value ?? focused.value ?? pinned.value)));
function clearPoint() {
  hovered.value = focused.value = pinned.value = null;
}

watch(() => [props.players, props.horizontal?.id, props.vertical?.id], clearPoint);

function coordinate(value: number, metric: Definition, covered: number, games: number) {
  const text = metricValue(value, metric.unit);
  return covered === games ? text : `${text} (${covered}/${games} parties)`;
}

function pointLabel(point: NonNullable<typeof active.value>) {
  const { horizontal, vertical } = props;
  if (!horizontal || !vertical) return point.name;
  return [
    point.name, point.context, `${point.games} ${point.games === 1 ? "partie" : "parties"}`,
    `${horizontal.label} ${coordinate(point.x, horizontal, point.xGames, point.games)}`,
    `${vertical.label} ${coordinate(point.y, vertical, point.yGames, point.games)}`,
  ].filter(Boolean).join(" · ");
}
</script>

<template>
  <figure class="surface scatter-card" :aria-busy="pending || undefined">
    <figcaption class="scatter-heading">
      <div>
        <h2>Comparaison des joueurs</h2>
        <p v-if="dataset && !pending" class="caption">
          {{ dataset.points.length }} sur {{ players.length }} {{ players.length === 1 ? 'joueur' : 'joueurs' }} avec les deux métriques
        </p>
      </div>
      <slot name="controls" />
    </figcaption>
    <p v-if="pending" class="caption" role="status">Actualisation du graphique…</p>
    <div v-else-if="dataset && horizontal && vertical" class="scatter-chart" role="group"
      :aria-label="`Nuage de points, ${horizontal.label} en abscisse et ${vertical.label} en ordonnée`" @keydown.esc.stop="clearPoint">
      <span class="axis-name y-name">{{ vertical.label }}</span>
      <div class="plot">
        <div v-for="tick in dataset.y.ticks" :key="tick" class="tick tick-y" aria-hidden="true"
          :style="{ bottom: `${dataset.y.position(tick)}%` }"><span>{{ metricValue(tick, vertical.unit) }}</span></div>
        <div v-for="(tick, index) in dataset.x.ticks" :key="tick" class="tick tick-x" :class="{ 'tick-start': index === 0 }" aria-hidden="true"
          :style="{ left: `${dataset.x.position(tick)}%` }"><span>{{ metricValue(tick, horizontal.unit) }}</span></div>
        <button v-for="point in dataset.points" :key="point.key" type="button" class="point"
          :class="{ 'point-active': active?.key === point.key, 'label-left': point.left > 66 }"
          :style="{ left: `${point.left}%`, top: `${point.top}%` }"
          :aria-label="pointLabel(point)" :aria-pressed="pinned === point.key"
          @pointerenter="(event) => { if (event.pointerType === 'mouse') hovered = point.key }"
          @pointerleave="hovered = null"
          @focus="(event) => { if ((event.target as HTMLElement).matches(':focus-visible')) focused = point.key }"
          @blur="focused = null"
          @click="pinned = pinned === point.key ? null : point.key">
          <span v-if="point.showName" class="point-name" aria-hidden="true">{{ point.name }}</span>
        </button>
        <div v-if="active" class="point-tip" :class="{ 'tip-above': active.top >= 50 }" aria-hidden="true"
          :style="{ '--tip-x': `${active.left}%`, '--tip-y': `${active.top}%` }">
          <strong>{{ active.name }}</strong>
          <span class="caption">{{ active.context }}{{ active.context ? ' · ' : '' }}{{ active.games }} {{ active.games === 1 ? 'partie' : 'parties' }}</span>
          <span>{{ horizontal.label }} <b>{{ coordinate(active.x, horizontal, active.xGames, active.games) }}</b></span>
          <span>{{ vertical.label }} <b>{{ coordinate(active.y, vertical, active.yGames, active.games) }}</b></span>
        </div>
      </div>
      <span class="axis-name x-name">{{ horizontal.label }}</span>
    </div>
    <p v-else class="caption" role="status">
      {{ players.length ? 'Aucun joueur ne dispose des deux métriques dans cette sélection.' : 'Aucune partie joueur dans cette sélection.' }}
    </p>
  </figure>
</template>

<style scoped>
.scatter-card { min-width: 0; margin: 0; border-top-color: var(--border-strong); }
.scatter-heading { display: flex; justify-content: space-between; align-items: end; gap: 8px 18px; flex-wrap: wrap; margin-bottom: 16px; }
.scatter-heading h2 { margin: 0; font-size: clamp(1.55rem, 2.7vw, 2.05rem); line-height: 1.05; }
.scatter-heading p { margin: 4px 0 0; }
.scatter-chart { --axis-gutter: 3.4rem; container: scatter / inline-size; }
.axis-name { display: block; color: var(--text-secondary); font-size: .76rem; font-weight: 700; }
.y-name { margin: 0 0 7px var(--axis-gutter); }
.x-name { margin: 28px 8px 0 0; text-align: right; }
.plot { position: relative; height: clamp(274px, 30vw, 390px); margin-inline: var(--axis-gutter) 18px; background: var(--bg-base); }
.tick { position: absolute; color: var(--text-tertiary); pointer-events: none; font: 500 .65rem/1.35 var(--font-mono); }
.tick span { position: absolute; white-space: nowrap; }
.tick-y { inset-inline: 0; border-top: 1px solid var(--border-subtle); }
.tick-y span { right: calc(100% + 6px); transform: translateY(-50%); }
.tick-x { inset-block: 0; border-left: 1px solid var(--border-subtle); }
.tick-x span { top: calc(100% + 5px); transform: translateX(-50%); }
.point { position: absolute; z-index: 1; width: 22px; height: 22px; transform: translate(-50%, -50%); border: 0; padding: 0; border-radius: 50%; background: none; color: var(--text-primary); cursor: pointer; }
.point::before { content: ""; position: absolute; inset: 5px; border: 1px solid var(--text-primary); border-radius: 50%; background: var(--chart-bar); }
.point-active { z-index: 2; }
.point-active::before, .point:focus-visible::before { inset: 3px; background: var(--chart-highlight); }
.point:focus-visible { outline: 2px solid var(--accent-strong); }
.point-name { display: none; position: absolute; pointer-events: none; left: 100%; top: 50%; transform: translateY(-50%); width: max-content; max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .73rem; font-weight: 600; text-shadow: 0 0 4px var(--bg-base), 0 0 4px var(--bg-base); }
.label-left .point-name { left: auto; right: 100%; }
.point-active .point-name { visibility: hidden; }
.point-tip { --tip-width: min(13.5rem, 100%); position: absolute; z-index: 3; pointer-events: none; left: clamp(0px, calc(var(--tip-x) - 2rem), calc(100% - var(--tip-width))); top: calc(var(--tip-y) + 13px); width: var(--tip-width); padding: 8px 10px; background: var(--bg-surface-raised); border: 1px solid var(--border-strong); border-radius: var(--radius-md); box-shadow: var(--shadow-card); font-size: .74rem; display: grid; gap: 3px; overflow-wrap: anywhere; }
.point-tip.tip-above { top: auto; bottom: calc(100% - var(--tip-y) + 13px); }
.point-tip > span:not(.caption) { display: flex; justify-content: space-between; gap: 6px; }
.point-tip .caption { font-size: .69rem; }
@container scatter (min-width: 450px) {
  .point-name { display: block; }
}
@container scatter (max-width: 350px) {
  .tick { font-size: .58rem; }
  .tick-start span { transform: none; }
}
</style>
