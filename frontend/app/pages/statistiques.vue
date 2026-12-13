<script setup lang="ts">
useSeoMeta({
  title: "Statistiques LoL Esports : joueurs, équipes et champions | RiftData",
  description: "Comparez le KDA, le taux de victoire et les performances des joueurs et des équipes professionnelles de League of Legends par ligue, saison et patch.",
});
</script>

<template>
  <div class="esports-page">
    <header class="page-heading"><h1>Statistiques LoL Esports</h1><p>Comparez le KDA, le taux de victoire et les performances des joueurs et des équipes, par ligue, saison et patch.</p></header>
    <StatsBoard />
  </div>
</template>
