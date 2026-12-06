<script setup lang="ts">
import type { Api, SearchResult } from "~/api/esports";
import { entityPath } from "~/utils/esports";

const dialog = ref<HTMLDialogElement>();
const field = ref<HTMLInputElement>();
const term = ref("");
const results = ref<SearchResult[]>([]);
const status = ref<"idle" | "loading" | "ready" | "error">("idle");
const base = String(useRuntimeConfig().public.apiBase).replace(/\/$/, "");
const labels = { league: "Ligue", team: "Équipe", player: "Joueur" };
let abort: AbortController | undefined;

watch(term, (value, _old, cleanup) => {
  results.value = [];
  status.value = value.trim().length >= 2 ? "loading" : "idle";
  if (status.value === "idle") return;
  const active = new AbortController();
  abort = active;
  const wait = setTimeout(async () => {
    try {
      const { data } = await $fetch<Api<SearchResult[]>>(`${base}/esports/search`, { query: { q: value.trim() }, signal: active.signal });
      if (!active.signal.aborted) { results.value = data; status.value = "ready"; }
    } catch {
      if (!active.signal.aborted) status.value = "error";
    }
  }, 160);
  cleanup(() => { clearTimeout(wait); active.abort(); });
});

function open() {
  dialog.value?.showModal();
  field.value?.focus();
}

function close() {
  dialog.value?.close();
  abort?.abort();
  term.value = "";
}

async function first() {
  const result = results.value[0];
  if (!result) return;
  close();
  await navigateTo(entityPath(result.type, result.key));
}
</script>

<template>
  <button class="btn search-button" type="button" aria-label="Rechercher une équipe, un joueur ou une ligue" @click="open">
    <span class="search-icon" aria-hidden="true"></span><span class="search-label">Rechercher</span>
  </button>
  <dialog ref="dialog" class="search-dialog" aria-label="Recherche RiftData" @close="close">
    <form class="search-form" role="search" @submit.prevent="first">
      <input ref="field" v-model="term" class="filter-input" type="search" maxlength="100" placeholder="Équipe, joueur ou ligue" aria-label="Équipe, joueur ou ligue">
      <button class="btn" type="button" aria-label="Fermer la recherche" @click="close">✕</button>
    </form>
    <p v-if="status === 'idle'" class="caption search-status">Saisissez au moins deux caractères.</p>
    <p v-else-if="status === 'loading'" class="caption search-status" role="status">Recherche…</p>
    <p v-else-if="status === 'error'" class="caption search-status" role="alert">La recherche est momentanément indisponible.</p>
    <p v-else-if="!results.length" class="caption search-status" role="status">Aucun résultat.</p>
    <ul v-else class="search-results">
      <li v-for="item in results" :key="`${item.type}-${item.key}`">
        <NuxtLink :to="entityPath(item.type, item.key)" @click="close">
          <strong>{{ item.name }}</strong><small>{{ [labels[item.type], item.context].filter(Boolean).join(" · ") }}</small>
        </NuxtLink>
      </li>
    </ul>
  </dialog>
</template>

<style scoped>
.search-icon { width: 12px; height: 12px; margin: 0 3px 3px 0; border: 1.6px solid currentColor; border-radius: 50%; position: relative; }
.search-icon::after { content: ""; height: 6px; width: 1.6px; background: currentColor; transform: rotate(-45deg); position: absolute; right: -3px; bottom: -4px; }
.search-dialog { margin: min(13vh, 105px) auto auto; width: min(550px, calc(100vw - 28px)); max-height: 74vh; color: var(--text-primary); background: var(--bg-base); border: 1px solid var(--border-strong); border-radius: var(--radius-lg); padding: 14px; box-shadow: var(--shadow-card); }
.search-dialog::backdrop { background: #070a13a6; }
.search-form { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
.search-status { margin: 16px 3px 3px; }
.search-results { list-style: none; padding: 0; margin: 9px 0 0; }
.search-results a { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; padding: 9px; border-radius: 7px; }
.search-results a:hover, .search-results a:focus-visible { background: var(--bg-hover); }
.search-results small { color: var(--text-secondary); }
@media (max-width: 1180px) { .search-label { display: none; } }
</style>
