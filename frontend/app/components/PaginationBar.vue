<script setup lang="ts">
import type { Pagination } from "~/api/esports";

defineProps<{ pagination: Pagination }>();
const filters = useEsportsFilters();
</script>

<template>
  <nav v-if="pagination.pages > 1 || pagination.page > 1" class="pagination" aria-label="Pagination">
    <NuxtLink v-if="pagination.page > 1" class="btn" :to="filters.to({ page: pagination.page - 1 })">← Précédent</NuxtLink>
    <span v-else class="btn unavailable" aria-disabled="true">← Précédent</span>
    <span class="caption font-mono">Page {{ pagination.page }} / {{ Math.max(1, pagination.pages) }}</span>
    <NuxtLink v-if="pagination.page < pagination.pages" class="btn" :to="filters.to({ page: pagination.page + 1 })">Suivant →</NuxtLink>
    <span v-else class="btn unavailable" aria-disabled="true">Suivant →</span>
  </nav>
</template>

<style scoped>
.pagination { display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
.unavailable { opacity: .48; cursor: default; }
</style>
