<script setup lang="ts">
import type { BracketEdge, BracketMatch, CompetitionBracket } from "~/api/esports";
import { bracketCard, layoutBracket } from "~/utils/bracket-layout";
import { fixturePath } from "~/utils/esports";

const props = defineProps<{ bracket: CompetitionBracket; initiallyOpen: boolean; context?: string }>();
const titleId = useId();
const expanded = ref(props.initiallyOpen);
const viewport = ref<HTMLElement>();
const panel = ref<HTMLElement>();
const hovered = ref<string | null>(null);
const zoom = ref(1);
const fullscreen = ref(false);
const fullscreenAvailable = ref(false);
const dragging = ref(false);
let pointer: { id: number; x: number; y: number; left: number; top: number } | null = null;
let lastDrag = -Infinity;
let manualZoom = false;

const layout = computed(() => props.bracket.coverage === "list" ? null : layoutBracket(props.bracket.matches, props.bracket.edges));
const matchById = computed(() => new Map(props.bracket.matches.map((match) => [match.id, match])));
const fallback = computed(() => {
  const groups = new Map<string, BracketMatch[]>();
  for (const match of props.bracket.matches) {
    const label = match.round !== null ? match.label : match.section ?? "Matchs";
    const list = groups.get(label) ?? [];
    list.push(match);
    groups.set(label, list);
  }
  return groups;
});
const trails = computed(() => {
  const team = hovered.value;
  const matches = new Set(props.bracket.matches.filter((match) => match.opponents.some((side) => side.key === team)).map((match) => match.id));
  const paths = new Set<BracketEdge>();
  if (!team) return { matches, paths };
  for (const edge of layout.value?.paths ?? []) {
    const from = matchById.value.get(edge.from);
    const to = matchById.value.get(edge.to);
    if (!from || !to || !matches.has(from.id)) continue;
    if (edge.outcome === "reset" && matches.has(to.id)) paths.add(edge);
    if (edge.outcome === "reset" || from.state !== "finished" || !from.winner) continue;
    const winner = Number(from.winner) - 1;
    if (from.opponents[edge.outcome === "winner" ? winner : 1 - winner]?.key !== team) continue;
    const slot = edge.slot === null ? null : to.opponents[edge.slot];
    if (slot?.key && slot.key !== team) continue;
    paths.add(edge);
    matches.add(to.id);
  }
  return { matches, paths };
});

const outcomes = { winner: "Le gagnant rejoint", loser: "Le perdant rejoint", reset: "Rejoué si un reset est nécessaire" };
const laneLabels = { upper: "Tableau supérieur", lower: "Tableau inférieur", single: null, final: null };
function matchup(id: string) {
  const match = matchById.value.get(id);
  if (!match) return "";
  const teams = match.opponents.map((team, slot) => match.byeSlots.includes(slot) ? "Exempt" : team.name).join(" – ");
  return `${match.label} · ${teams}`;
}

onMounted(() => { fullscreenAvailable.value = Boolean(document.fullscreenEnabled); });

async function setZoom(value: number, minimum = .18) {
  manualZoom = true;
  const element = viewport.value;
  if (!element) return;
  const old = zoom.value;
  const x = (element.scrollLeft + element.clientWidth / 2) / old;
  const y = (element.scrollTop + element.clientHeight / 2) / old;
  zoom.value = Math.min(1.7, Math.max(minimum, Math.round(value * 100) / 100));
  await nextTick();
  element.scrollLeft = x * zoom.value - element.clientWidth / 2;
  element.scrollTop = y * zoom.value - element.clientHeight / 2;
}

function fit() {
  if (!viewport.value || !layout.value) return;
  void setZoom(Math.min(1, Math.floor(100 * viewport.value.clientWidth / layout.value.width) / 100), .01);
}

watch(viewport, (element, _previous, onCleanup) => {
  if (!element || !layout.value || typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(() => {
    if (manualZoom || !layout.value) return;
    const ratio = Math.floor(100 * (element.clientWidth - 1) / layout.value.width) / 100;
    zoom.value = ratio >= .8 ? Math.min(1, ratio) : 1;
  });
  observer.observe(element);
  onCleanup(() => observer.disconnect());
}, { flush: "post" });

async function toggleFullscreen() {
  if (!panel.value) return;
  try {
    if (document.fullscreenElement === panel.value) await document.exitFullscreen();
    else await panel.value.requestFullscreen();
  } catch {
    fullscreenAvailable.value = false;
  }
}

function updateFullscreen() {
  fullscreen.value = document.fullscreenElement === panel.value;
}

function startDrag(event: PointerEvent) {
  const element = viewport.value;
  if (!element || event.pointerType !== "mouse" || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
}

function moveDrag(event: PointerEvent) {
  const element = viewport.value;
  if (!element || !pointer || pointer.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!dragging.value && Math.hypot(dx, dy) < 6) return;
  if (!dragging.value) {
    dragging.value = true;
    hovered.value = null;
    element.setPointerCapture(event.pointerId);
  }
  element.scrollLeft = pointer.left - dx;
  element.scrollTop = pointer.top - dy;
}

function stopDrag() {
  if (dragging.value) lastDrag = performance.now();
  pointer = null;
  dragging.value = false;
}

function preventDragClick(event: MouseEvent) {
  if (event.detail > 0 && performance.now() - lastDrag < 320) {
    event.preventDefault();
    event.stopPropagation();
  }
}
</script>

<template>
  <details class="surface tournament" :open="initiallyOpen || undefined"
    @toggle="expanded = ($event.currentTarget as HTMLDetailsElement).open">
    <summary class="tournament-summary">
      <span :id="titleId" class="bracket-title">{{ bracket.label }}<span v-if="context" class="context"> · {{ context }}</span></span>
      <span v-if="bracket.champion" class="champion">
        <span class="caption">Champion</span> <strong>{{ bracket.champion.name }}</strong>
      </span>
    </summary>
    <div v-if="expanded" ref="panel" class="bracket-panel"
      @fullscreenchange="updateFullscreen">
      <div v-if="layout" class="bracket-toolbar">
        <div v-if="layout.paths.length" class="line-legend">
          <span v-if="layout.paths.some((edge) => edge.outcome === 'winner')"><i /> Gagnant</span>
          <span v-if="layout.paths.some((edge) => edge.outcome === 'loser')"><i class="dashed" /> Perdant</span>
          <span v-if="layout.paths.some((edge) => edge.outcome === 'reset')"><i class="dotted" /> Reset conditionnel</span>
        </div>
        <div class="bracket-controls" role="group" aria-label="Affichage du tableau">
          <button type="button" aria-label="Zoom arrière" title="Zoom arrière" :disabled="zoom <= .18" @click="setZoom(zoom - .15)">−</button>
          <button type="button" :aria-label="`Zoom ${Math.round(zoom * 100)} %. Rétablir à 100 %`" @click="setZoom(1)">{{ Math.round(zoom * 100) }} %</button>
          <button type="button" aria-label="Zoom avant" title="Zoom avant" :disabled="zoom >= 1.7" @click="setZoom(zoom + .15)">+</button>
          <button type="button" @click="fit">Ajuster à l’écran</button>
          <button v-if="fullscreenAvailable" type="button" :aria-pressed="fullscreen" @click="toggleFullscreen">
            {{ fullscreen ? 'Quitter le plein écran' : 'Plein écran' }}
          </button>
        </div>
      </div>
      <p v-if="bracket.coverage !== 'graph'" class="caption bracket-note">
        {{ bracket.coverage === 'list' ? 'Les relations de ce tableau ne sont pas disponibles. Les matchs sont présentés en liste.'
          : 'La source ne documente qu’une partie du tableau. Les lignes suivent les relations confirmées.' }}
      </p>
      <div v-if="layout" ref="viewport" class="bracket-viewport" :class="{ dragging }" tabindex="0" role="region" :aria-labelledby="titleId"
        @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag" @pointercancel="stopDrag" @lostpointercapture="stopDrag"
        @pointerleave="!dragging && stopDrag()" @click.capture="preventDragClick" @dragstart.prevent>
        <div class="bracket-window" :style="{ width: `${layout.width * zoom}px`, height: `${layout.height * zoom}px` }">
          <div class="bracket-canvas" :style="{ width: `${layout.width}px`, height: `${layout.height}px`, transform: `scale(${zoom})` }">
            <div v-for="band in layout.bands" :key="band.lane" class="bracket-band" :class="band.lane"
              :style="{ top: `${band.y}px`, height: `${band.height}px` }">
              <span v-if="laneLabels[band.lane]">{{ laneLabels[band.lane] }}</span>
            </div>
            <svg class="bracket-lines" :width="layout.width" :height="layout.height" aria-hidden="true">
              <path v-for="edge in layout.paths" :key="`${edge.from}-${edge.to}-${edge.outcome}`" :d="edge.d"
                :class="[edge.outcome, { active: hovered && trails.paths.has(edge), muted: hovered && !trails.paths.has(edge) }]" />
            </svg>
            <h4 v-for="heading in layout.headings" :key="`${heading.x}-${heading.y}`" class="bracket-round"
              :style="{ left: `${heading.x}px`, top: `${heading.y}px`, width: `${bracketCard.width}px` }">{{ heading.labels.join(' / ') }}</h4>
            <div v-for="match in bracket.matches" :key="match.id" class="bracket-position"
              :class="{ highlighted: hovered && trails.matches.has(match.id) }"
              :style="{ left: `${layout.positions.get(match.id)?.x}px`, top: `${layout.positions.get(match.id)?.y}px`, width: `${bracketCard.width}px` }">
              <BracketMatchCard :match="match" @highlight="hovered = dragging ? null : $event" />
            </div>
          </div>
        </div>
      </div>
      <div v-else class="fallback-rounds">
        <section v-for="[label, matches] in fallback" :key="label">
          <h4>{{ label }}</h4>
          <div class="fallback-cards"><BracketMatchCard v-for="match in matches" :key="match.id" :match="match" /></div>
        </section>
      </div>
      <div v-if="bracket.edges.length || bracket.related.length || bracket.references.length" class="bracket-footer">
        <details v-if="bracket.edges.length || bracket.related.length" class="text-connections">
          <summary>Parcours et qualifications</summary>
          <ul>
            <li v-for="edge in bracket.edges" :key="`${edge.from}-${edge.to}-${edge.outcome}`">
              <NuxtLink class="text-link" :to="fixturePath(edge.from)" :prefetch="false">{{ matchup(edge.from) }}</NuxtLink>
              <span> · {{ outcomes[edge.outcome] }} </span>
              <NuxtLink class="text-link" :to="fixturePath(edge.to)" :prefetch="false">{{ matchup(edge.to) }}</NuxtLink>
              <span v-if="edge.slot !== null"> (équipe {{ edge.slot + 1 }})</span>
            </li>
            <li v-for="edge in bracket.related" :key="`${edge.from.id}-${edge.to.id}-${edge.outcome}`">
              <NuxtLink class="text-link" :to="fixturePath(edge.from.id)" :prefetch="false">{{ edge.from.label }}</NuxtLink>
              <span> · {{ outcomes[edge.outcome] }} </span>
              <NuxtLink class="text-link" :to="fixturePath(edge.to.id)" :prefetch="false">{{ edge.to.label }}</NuxtLink>
            </li>
          </ul>
        </details>
        <a v-for="(source, index) in bracket.references" :key="source" :href="source" class="caption text-link" target="_blank" rel="noopener noreferrer">
          Source complémentaire{{ bracket.references.length > 1 ? ` ${index + 1}` : '' }} ↗
        </a>
      </div>
    </div>
  </details>
</template>

<style scoped>
.tournament { padding: 0; min-width: 0; }
.tournament-summary { padding: 13px 15px; cursor: pointer; color: var(--accent); }
.bracket-title { color: var(--text-primary); font: 700 1.35rem / 1.2 var(--font-display); }
.context { color: var(--text-secondary); font-size: .88em; }
.champion { display: inline-flex; vertical-align: middle; align-items: center; gap: 7px; color: var(--text-primary); margin-inline-start: 14px; font-size: .78rem; }
.bracket-panel { padding: 0 14px 14px; min-width: 0; }
.bracket-toolbar, .bracket-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.bracket-toolbar { padding-block: 4px 10px; }
.bracket-controls, .line-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.bracket-controls { margin-inline-start: auto; }
.bracket-controls button {
  cursor: pointer; min-height: 32px; border: 1px solid var(--border-strong); border-radius: var(--radius-md);
  padding: 3px 8px; color: var(--text-primary); background: var(--bg-surface-raised); font: 500 .69rem var(--font-mono);
}
.bracket-controls button:disabled { opacity: .58; cursor: default; }
.bracket-controls button:hover:enabled { background: var(--bg-hover); border-color: var(--accent); }
.line-legend { gap: 12px; color: var(--text-secondary); font-size: .72rem; }
.line-legend span { display: inline-flex; align-items: center; gap: 5px; }
.line-legend i { width: 17px; border-top: 2px solid var(--accent); }
.line-legend i.dashed { border-top: 2px dashed var(--text-tertiary); }
.line-legend i.dotted { border-top: 2px dotted var(--text-tertiary); }
.bracket-note { margin: 0 0 9px; }
.bracket-viewport {
  max-height: min(660px, 72vh); overflow: auto; overscroll-behavior: contain; cursor: grab; user-select: none;
  border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-base);
}
.bracket-viewport.dragging, .bracket-viewport.dragging :deep(a) { cursor: grabbing; }
.bracket-window { position: relative; overflow: clip; }
.bracket-canvas { position: absolute; transform-origin: left top; }
.bracket-band {
  position: absolute; inset-inline: 8px; pointer-events: none; border-top: 1px solid var(--border-subtle);
}
.bracket-band.upper, .bracket-band.lower { background: color-mix(in srgb, var(--bg-surface-raised) 44%, transparent); }
.bracket-band.lower { border-top: 1px dashed var(--border-strong); }
.bracket-band span {
  position: absolute; inset: 6px auto auto 14px; color: var(--text-secondary);
  font: 500 .68rem var(--font-mono); text-transform: uppercase; letter-spacing: .05em;
}
.bracket-round {
  position: absolute; color: var(--text-primary); margin: 0;
  font: 700 1.04rem / 1.13 var(--font-display); text-wrap: balance;
}
.bracket-lines { position: absolute; inset: 0; pointer-events: none; }
.bracket-lines path {
  fill: none; stroke: var(--accent); stroke-width: 1.5; stroke-linejoin: round; vector-effect: non-scaling-stroke;
}
.bracket-lines .loser { stroke: var(--text-tertiary); stroke-dasharray: 5 4; }
.bracket-lines .reset { stroke: var(--text-tertiary); stroke-dasharray: 1 4; stroke-linecap: round; }
.bracket-lines .active { stroke: var(--accent-strong); stroke-width: 2.5; }
.bracket-lines .muted { opacity: .28; }
.bracket-position { position: absolute; }
.bracket-position.highlighted { outline: 2px solid var(--accent-strong); outline-offset: 2px; border-radius: var(--radius-lg); }
.bracket-footer { padding-top: 9px; }
.text-connections { color: var(--text-secondary); font-size: .78rem; }
.text-connections summary { cursor: pointer; width: fit-content; }
.text-connections li + li { margin-block-start: 5px; }
.fallback-rounds { display: grid; gap: 12px; }
.fallback-rounds h4 { font: 700 1.05rem var(--font-display); margin: 4px 0 8px; }
.fallback-cards { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 214px), 1fr)); }
.bracket-panel:fullscreen { display: flex; flex-direction: column; padding: 16px; background: var(--bg-surface); overflow: auto; }
.bracket-panel:fullscreen .bracket-viewport { max-height: none; flex: 1; }
@media (max-width: 600px) {
  .bracket-panel { padding-inline: 9px; }
  .bracket-controls { margin-inline-start: 0; }
  .bracket-title { font-size: 1.19rem; }
}
</style>
