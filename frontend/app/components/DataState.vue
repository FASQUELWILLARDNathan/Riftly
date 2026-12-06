<script setup lang="ts">
defineProps<{ message: string; loading?: boolean; error?: boolean }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <div class="state" :class="{ 'state-error': error }" :role="error ? 'alert' : 'status'" :aria-busy="loading || undefined">
    <span v-if="loading" class="spinner" aria-hidden="true"></span>
    <span>{{ message }}</span>
    <button v-if="error" class="btn" type="button" @click="$emit('retry')">Réessayer</button>
  </div>
</template>

<style scoped>
.state { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-height: 84px; border: 1px dashed var(--border-strong); border-radius: var(--radius-md); padding: 18px; color: var(--text-secondary); font-size: .88rem; line-height: 1.5; }
.state-error { border-style: solid; color: var(--text-primary); }
.spinner { width: 15px; height: 15px; border-radius: 50%; border: 2px solid var(--border-strong); border-top-color: var(--accent); animation: spin .75s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
