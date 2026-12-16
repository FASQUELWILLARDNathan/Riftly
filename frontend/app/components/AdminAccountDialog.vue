<script setup lang="ts">
import type { AdminAccount, AdminAction } from "@/api/admin";

const props = defineProps<{ account: AdminAccount; action: AdminAction; saving: boolean; error: string | null }>();
const emit = defineEmits<{ close: []; confirm: [password: string] }>();
const dialog = ref<HTMLDialogElement>();
const password = ref("");
const title = computed(() => props.action.type === "revoke-sessions" ? "Révoquer les sessions" :
  props.action.role === "ADMIN" ? "Nommer administrateur" : "Retirer le rôle administrateur");

onMounted(() => dialog.value?.showModal());

function close() {
  if (!props.saving) dialog.value?.close();
}

function confirm() {
  if (props.saving || !password.value) return;
  emit("confirm", password.value);
  password.value = "";
}
</script>

<template>
  <dialog ref="dialog" aria-labelledby="account-action-title" @close="emit('close')" @cancel.prevent="close">
    <form @submit.prevent="confirm">
      <h2 id="account-action-title">{{ title }}</h2>
      <p v-if="action.type === 'change-role'">Le rôle de <strong>{{ account.username }}</strong> sera modifié et ses sessions actives seront fermées.</p>
      <p v-else>Les sessions actives de <strong>{{ account.username }}</strong> seront fermées. Le compte pourra se reconnecter.</p>
      <label>Votre mot de passe
        <input v-model="password" type="password" autocomplete="current-password" required autofocus :disabled="saving" />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="buttons">
        <button type="button" :disabled="saving" @click="close">Annuler</button>
        <button class="primary" type="submit" :disabled="saving">{{ saving ? 'En cours…' : 'Confirmer' }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog { padding: 24px; width: min(440px, calc(100vw - 30px)); border: 1px solid var(--border-strong); border-radius: 10px; background: var(--bg-surface); color: var(--text-primary); }
dialog::backdrop { background: #10091bd4; }
h2 { font-size: 1.9rem; margin: 0; }
p { color: var(--text-secondary); font-size: .9rem; line-height: 1.55; }
label { display: grid; gap: 7px; font-size: .82rem; font-weight: 650; }
input, button { font: inherit; color: inherit; border: 1px solid var(--border-strong); border-radius: 5px; background: var(--bg-base); min-height: 40px; padding: 8px 12px; }
.error { color: var(--esports-live); }
.buttons { margin-top: 20px; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
button { cursor: pointer; font-size: .84rem; font-weight: 650; }
button.primary { background: var(--accent-strong); color: var(--bg-base); border-color: var(--accent-strong); }
button:disabled { opacity: .65; cursor: wait; }
</style>
