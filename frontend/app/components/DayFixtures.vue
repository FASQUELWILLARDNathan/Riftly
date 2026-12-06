<script setup lang="ts">
import type { Day } from "~/api/esports";
import { dayLabel } from "~/utils/esports";

defineProps<{ day: Day; title?: string; status?: string; link?: boolean }>();
</script>

<template>
  <section class="day">
    <div class="section-heading">
      <h3>{{ title ?? dayLabel(day.day) }} <small v-if="day.total">{{ day.total }}</small></h3>
      <NuxtLink v-if="link && day.total" class="text-link" :to="{ path: '/matchs', query: { from: day.day, to: day.day, status: status || 'all' } }">
        Tout voir →
      </NuxtLink>
    </div>
    <div v-if="day.matches.length" class="fixture-list">
      <MatchCard v-for="match in day.matches" :key="match.id" :match="match" />
    </div>
    <slot v-else />
  </section>
</template>

<style scoped>
.day { min-width: 0; }
h3 { text-transform: capitalize; }
h3 small { font: 500 .72rem var(--font-mono); margin-left: 6px; color: var(--text-secondary); }
</style>
