<script setup lang="ts">
useSeoMeta({ title: "Calendrier des matchs · RiftData", description: "Calendrier, directs et résultats League of Legends esport par date, ligue et équipe." });
</script>

<template>
  <div class="esports-page">
    <header class="page-heading">
      <h1>Calendrier des matchs</h1>
      <p>Horaires, directs et résultats League of Legends.</p>
    </header>
    <CalendarView />
  </div>
</template>
