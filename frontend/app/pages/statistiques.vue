<script setup lang="ts">
useSeoMeta({ title: "Statistiques LoL esport · RiftData", description: "Statistiques des joueurs et des équipes League of Legends, par saison, ligue et patch." });
</script>

<template>
  <div class="esports-page">
    <header class="page-heading"><h1>Statistiques</h1><p>Comparez les performances dans un même périmètre de compétition.</p></header>
    <StatsBoard />
  </div>
</template>
