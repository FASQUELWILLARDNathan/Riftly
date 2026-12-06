<script setup lang="ts">
import { api, ApiError } from "~/api/client";
import type { Api, Fixture, Votes } from "~/api/esports";

const props = defineProps<{ match: Fixture }>();
const auth = useAuthStore();
const base = String(useRuntimeConfig().public.apiBase).replace(/\/$/, "");
const { data, refresh, error } = await useFetch<Api<Votes>>(() => `${base}/predictions/${encodeURIComponent(props.match.id)}/community`, { lazy: true });
const userVote = ref<1 | 2 | null>(null);
const voting = ref(false);
const message = ref("");
const canVote = computed(() => ["upcoming", "live", "unconfirmed"].includes(props.match.state)
  && props.match.opponents.every((opponent) => !!opponent.key));
watch([() => auth.user?.id, () => props.match.id], async ([userId, id], _old, cleanup) => {
  userVote.value = null;
  message.value = "";
  if (!userId) return;
  let current = true;
  cleanup(() => { current = false; });
  try {
    const { data } = await api.predictions.myVote(id);
    if (current) userVote.value = data?.predictedWinner ?? null;
  } catch {
    if (current) message.value = "Votre vote est momentanément indisponible.";
  }
}, { immediate: import.meta.client });

async function vote(choice: 1 | 2) {
  if (voting.value || userVote.value === choice) return;
  if (!auth.isAuthenticated) { message.value = "Connectez-vous pour enregistrer votre vote."; return; }
  const id = props.match.id;
  const changed = userVote.value !== null;
  voting.value = true;
  try {
    await api.predictions.vote(id, choice);
    if (props.match.id === id) {
      userVote.value = choice;
      message.value = changed ? "Vote mis à jour." : "Vote enregistré.";
      await refresh();
    }
  } catch (failure) {
    message.value = failure instanceof ApiError && failure.status === 401
      ? "Connectez-vous pour enregistrer votre vote." : "Impossible d’enregistrer le vote.";
  } finally { voting.value = false; }
}
</script>

<template>
  <section class="surface votes">
    <div class="section-heading"><h2>Votes de la communauté</h2><span v-if="data" class="caption">{{ data.data.totalVotes }} votes</span></div>
    <div v-if="data?.data.totalVotes" class="vote-shares">
      <span>{{ match.opponents[0]?.name }} <strong>{{ data.data.teamAPercent }} %</strong></span>
      <span>{{ match.opponents[1]?.name }} <strong>{{ data.data.teamBPercent }} %</strong></span>
    </div>
    <p v-else-if="error" class="caption">Votes momentanément indisponibles.</p>
    <p v-else-if="data" class="caption">Aucun vote enregistré.</p>
    <div v-if="canVote" class="vote-actions">
      <button v-for="(team, index) in match.opponents" :key="index" class="btn" type="button" :disabled="voting"
        :aria-pressed="userVote === index + 1" @click="vote(index === 0 ? 1 : 2)">{{ team.name }}</button>
      <NuxtLink v-if="!auth.isAuthenticated" class="text-link" to="/connexion">Connexion</NuxtLink>
    </div>
    <p v-if="message" class="caption" role="status">{{ message }}</p>
  </section>
</template>

<style scoped>
.vote-actions, .vote-shares { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
.vote-shares { gap: 16px; }
.vote-shares + .vote-actions { margin-top: 12px; }
.vote-shares strong { margin-left: 5px; color: var(--accent-strong); font-family: var(--font-mono); }
.vote-actions [aria-pressed="true"] { border-color: var(--accent-strong); }
</style>
