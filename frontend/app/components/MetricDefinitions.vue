<script setup lang="ts">
import type { Definition } from "~/api/esports";

defineProps<{ definitions: Definition[] }>();
</script>

<template>
  <details v-if="definitions.length" class="definitions">
    <summary>Définitions des métriques</summary>
    <dl><template v-for="definition in definitions" :key="definition.id">
      <dt>{{ definition.label }}</dt><dd>{{ definition.formula }}</dd>
    </template></dl>
  </details>
</template>

<style scoped>
.definitions summary { cursor: pointer; }
.definitions dl { display: grid; grid-template-columns: minmax(110px, .4fr) 1fr; gap: 7px 12px; margin: 12px 0 0; font-size: .83rem; }
.definitions dd { margin: 0; color: var(--text-secondary); }
</style>
