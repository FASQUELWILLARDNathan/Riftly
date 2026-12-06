<script setup lang="ts">
import type { EntityType, Page } from "~/api/esports";

const props = defineProps<{ label: string; type: EntityType; modelValue?: string; league?: string; role?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: string | undefined] }>();
const text = ref("");
const selected = ref("");
const results = ref<{ key: string; name: string }[]>([]);
const state = ref<"idle" | "loading" | "ready" | "error">("idle");
const base = String(useRuntimeConfig().public.apiBase).replace(/\/$/, "");
const input = ref<HTMLInputElement>();
const opened = ref(false);

watch(() => props.modelValue, async (key, _old, cleanup) => {
  if (!key) { selected.value = ""; return; }
  const active = new AbortController();
  cleanup(() => active.abort());
  try {
    const result = await $fetch<Page<{ key: string; name: string }>>(`${base}/esports/${props.type}`, { query: { key, limit: 1 }, signal: active.signal });
    if (!active.signal.aborted) selected.value = result.data[0]?.name ?? key;
  } catch {
    if (!active.signal.aborted) selected.value = key;
  }
}, { immediate: import.meta.client });

watch([text, opened, () => props.league, () => props.role], ([query, isOpen], _old, cleanup) => {
  if (!isOpen) return;
  state.value = "loading";
  const active = new AbortController();
  const waiting = setTimeout(async () => {
    try {
      const { data } = await $fetch<Page<{ key: string; name: string }>>(`${base}/esports/${props.type}`,
        { query: { q: query.trim(), limit: 8, league: props.league, role: props.role }, signal: active.signal });
      if (!active.signal.aborted) { results.value = data; state.value = "ready"; }
    } catch {
      if (!active.signal.aborted) state.value = "error";
    }
  }, 130);
  cleanup(() => { clearTimeout(waiting); active.abort(); });
});

function choose(key: string | undefined, name = "") {
  selected.value = name;
  opened.value = false;
  text.value = "";
  emit("update:modelValue", key);
}

async function open() {
  opened.value = !opened.value;
  if (opened.value) { await nextTick(); input.value?.focus(); }
}
</script>

<template>
  <div class="field picker">
    <span>{{ label }}</span>
    <button class="btn" type="button" :aria-expanded="opened" :aria-label="`${label} · ${selected || 'Rechercher'}`" @click="open">
      {{ selected || (modelValue ? "Sélection en cours…" : "Rechercher") }} <span aria-hidden="true">⌄</span>
    </button>
    <div v-if="opened" class="picker-menu" @keydown.esc.stop="opened = false">
      <input ref="input" v-model="text" type="search" class="filter-input" maxlength="100" :aria-label="label" placeholder="Saisir un nom">
      <button v-if="modelValue" class="btn clear" type="button" @click="choose(undefined)">Retirer le filtre</button>
      <p v-if="state === 'loading'" class="caption" role="status">Recherche…</p>
      <p v-else-if="state === 'error'" class="caption" role="alert">Recherche indisponible.</p>
      <p v-else-if="!results.length" class="caption" role="status">Aucun résultat.</p>
      <ul v-else>
        <li v-for="item in results" :key="item.key"><button type="button" @click="choose(item.key, item.name)">{{ item.name }}</button></li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.picker { position: relative; }
.picker-menu { position: absolute; z-index: 4; width: min(230px, calc(100vw - 42px)); max-width: calc(100vw - 42px); min-width: 100%; padding: 8px; top: calc(100% + 5px); left: 0; background: var(--bg-base); border: 1px solid var(--border-strong); border-radius: var(--radius-md); box-shadow: var(--shadow-card); }
.picker-menu ul { list-style: none; padding: 4px 0 0; margin: 0; }
.picker-menu li button { width: 100%; border: 0; background: transparent; padding: 8px 7px; color: var(--text-primary); font: inherit; font-size: .82rem; text-align: left; cursor: pointer; border-radius: 5px; }
.picker-menu li button:hover { background: var(--bg-hover); }
.clear { min-height: 28px; margin-top: 6px; font-size: .76rem; }
@media (max-width: 640px) { .picker:nth-child(even) .picker-menu { left: auto; right: 0; } }
</style>
