<script setup lang="ts">
import type { Api, CalendarPage, Facets, Fixture, League } from "~/api/esports";
import { dayLabel, shiftDay, todayInParis } from "~/utils/esports";

const props = defineProps<{ league?: string; season?: number | null; status?: string; leagueOptions?: League[] }>();
const filters = useEsportsFilters();
const today = useState("calendar-today-paris", todayInParis);
const keys = ["from", "to", "team", "season", "split", "phase", "league", "page"];
const tab = computed(() => props.status ?? filters.value("status") ?? "upcoming");
const controls = computed(() => filters.query(keys));
const query = computed(() => ({
  ...controls.value, league: props.league ?? controls.value.league,
  season: props.season ?? controls.value.season, status: tab.value,
}));
const { data, pending, error, refresh } = await useEsports<CalendarPage>("/calendar", query);
useMatchUpdates(() => tab.value !== "finished" && refresh());
const { data: leagueList } = props.league ? { data: ref<Api<League[]>>() } : await useEsports<Api<League[]>>("/leagues");
const leagueOptions = computed(() => (props.leagueOptions ?? leagueList.value?.data ?? []).map((item) => ({ value: item.code, label: item.label })));
const facets = computed<Facets>(() => data.value?.options ?? { seasons: [], phases: [], splits: [] });
const displayDay = computed(() => filters.value("from") ?? today.value);
const groups = computed(() => {
  const grouped = new Map<string, { day: string | null; matches: Fixture[] }>();
  for (const match of data.value?.data ?? []) {
    const key = match.day ?? "unknown";
    const list = grouped.get(key) ?? { day: match.day, matches: [] as Fixture[] };
    list.matches.push(match);
    grouped.set(key, list);
  }
  return [...grouped.values()];
});
const tabs = [
  { value: "upcoming", label: "À venir" }, { value: "live", label: "En direct" },
  { value: "finished", label: "Résultats" }, { value: "all", label: "Tous les statuts" },
];

function onDay(day: string | undefined) {
  return filters.set({ from: day, to: day, status: !props.status && day && day < today.value && tab.value === "upcoming" ? "all" : filters.value("status") });
}
</script>

<template>
  <section class="calendar">
    <nav v-if="!status" class="tab-row" aria-label="Statut des matchs">
      <NuxtLink v-for="item in tabs" :key="item.value" :to="filters.to({ status: item.value })" :aria-current="tab === item.value ? 'true' : undefined">{{ item.label }}</NuxtLink>
    </nav>

    <div class="time-controls">
      <div class="date-navigation" aria-label="Navigation par date">
        <button class="btn" type="button" aria-label="Jour précédent" @click="onDay(shiftDay(displayDay, -1))">←</button>
        <label class="sr-only" for="calendar-day">Aller à la date</label>
        <input id="calendar-day" class="filter-input input-date" type="date" :value="filters.value('from') ?? ''"
          @change="onDay(($event.target as HTMLInputElement).value || undefined)">
        <button class="btn" type="button" aria-label="Jour suivant" @click="onDay(shiftDay(displayDay, 1))">→</button>
        <button class="btn" type="button" @click="onDay(today)">Aujourd’hui</button>
        <button v-if="controls.from || controls.to" class="btn" type="button" @click="onDay(undefined)">Toutes les dates</button>
      </div>
      <span class="caption">{{ data?.timezone ?? "Europe/Paris" }}</span>
    </div>

    <div class="filters" aria-label="Filtres du calendrier">
      <template v-if="!league">
        <QuerySelect label="Ligue" all="Toutes les ligues" :options="leagueOptions" :model-value="filters.value('league')"
          @update:model-value="(value) => filters.set({ league: value, split: undefined, phase: undefined, team: undefined })" />
        <QuerySelect label="Saison" all="Toutes les saisons" :options="facets.seasons.map((item) => ({ value: String(item), label: String(item) }))" :model-value="filters.value('season')"
          @update:model-value="(value) => filters.set({ season: value, split: undefined, phase: undefined })" />
        <QuerySelect v-if="facets.splits.length" label="Split" all="Tous les splits" :options="facets.splits" :model-value="filters.value('split')"
          @update:model-value="(value) => filters.set({ split: value })" />
        <QuerySelect v-if="facets.phases.length" label="Phase" all="Toutes les phases" :options="facets.phases" :model-value="filters.value('phase')"
          @update:model-value="(value) => filters.set({ phase: value })" />
      </template>
      <EntityPicker label="Équipe" type="teams" :league="league ?? filters.value('league')" :model-value="filters.value('team')"
        @update:model-value="(value) => filters.set({ team: value })" />
    </div>

    <DataState v-if="error" error message="Impossible de charger ce calendrier. Vérifiez la période ou réessayez." @retry="refresh()" />
    <DataState v-else-if="pending" loading message="Chargement des matchs…" />
    <DataState v-else-if="!groups.length" :message="tab === 'live' ? 'Aucun match en direct dans ce périmètre.' : 'Aucun match pour cette sélection.'" />
    <div v-else class="calendar-groups">
      <section v-for="group in groups" :key="group.day ?? 'unknown'">
        <h2 class="day-title">{{ dayLabel(group.day) }}</h2>
        <div class="fixture-list"><MatchCard v-for="match in group.matches" :key="match.id" :match="match" show-media /></div>
      </section>
    </div>
    <PaginationBar v-if="data && !error" :pagination="data.pagination" />
  </section>
</template>

<style scoped>
.calendar { display: grid; min-width: 0; gap: 17px; }
.time-controls, .date-navigation { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.time-controls { justify-content: space-between; }
.calendar-groups { display: grid; gap: 23px; }
.day-title { margin: 0 0 9px; font-size: 1.34rem; text-transform: capitalize; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
