<script setup lang="ts">
useSeoMeta({
  title: "Calendrier LoL Esports : horaires, directs et résultats | RiftData",
  description: "Consultez les matchs de League of Legends aujourd’hui et à venir. Filtrez les horaires, les directs et les résultats par ligue, équipe ou date.",
});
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
