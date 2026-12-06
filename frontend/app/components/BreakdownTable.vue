<script setup lang="ts">
import type { SplitResult } from "~/api/esports";
import { formatNumber } from "~/utils/esports";

withDefaults(defineProps<{ rows: SplitResult[]; label: string; unit?: string; labels?: Record<string, string> }>(), { unit: "Parties" });
</script>

<template>
  <div v-if="rows.length" class="table-wrap" tabindex="0" :aria-label="label">
    <table class="data-table">
      <thead><tr><th scope="col">{{ label }}</th><th scope="col">{{ unit }}</th><th scope="col">Victoires</th><th scope="col">Défaites</th><th scope="col">Taux de victoire</th></tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label"><th scope="row">{{ labels?.[row.label] ?? row.label }}</th><td>{{ row.games }}</td><td>{{ row.wins }}</td><td>{{ row.losses }}</td><td>{{ row.rate != null ? `${formatNumber(row.rate)} %` : "Donnée indisponible" }}</td></tr>
      </tbody>
    </table>
  </div>
  <DataState v-else message="Donnée indisponible pour cette sélection." />
</template>
