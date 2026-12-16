<script setup lang="ts">
import type { ActivityDay, AdminOverview } from "@/api/admin";

const props = defineProps<{ overview: AdminOverview }>();
const metrics = computed(() => [
  { label: "Comptes inscrits", value: props.overview.accounts, note: "Depuis l’ouverture des inscriptions" },
  { label: "Comptes connectés", value: props.overview.connectedAccounts, note: "Avec au moins une session valide" },
  { label: "Pronostics web", value: props.overview.predictions, note: "Votes enregistrés sur le site" },
  { label: "Équipes en favoris", value: props.overview.favorites, note: "Cumul des favoris de tous les comptes" },
]);
const series = [
  { key: "registrations", label: "Inscriptions" },
  { key: "predictions", label: "Pronostics" },
  { key: "favorites", label: "Favoris" },
] as const;
const numbers = new Intl.NumberFormat("fr-FR");
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const lastUpdated = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const total = (day: ActivityDay) => day.registrations + day.predictions + day.favorites;
const max = computed(() => {
  const peak = Math.max(0, ...props.overview.activity.map(total));
  const step = Math.max(1, Math.ceil(peak / 4));
  return step * 4;
});
const ticks = computed(() => [max.value, max.value * 0.75, max.value * 0.5, max.value * 0.25, 0]);
const dates = computed(() => {
  const { activity } = props.overview;
  const last = activity.length - 1;
  return [activity[0]!, activity[Math.floor(last / 2)]!, activity[last]!];
});
const memberCount = computed(() => props.overview.accounts - props.overview.administrators);
const adminShare = computed(() => props.overview.accounts ? 100 * props.overview.administrators / props.overview.accounts : 0);
</script>

<template>
  <div class="overview">
    <dl class="metrics" aria-label="Indicateurs de la plateforme">
      <div v-for="metric in metrics" :key="metric.label" class="metric">
        <dt>{{ metric.label }}</dt>
        <dd class="metric-value font-display">{{ numbers.format(metric.value) }}</dd>
        <dd class="metric-note">{{ metric.note }}</dd>
      </div>
    </dl>

    <div class="overview-grid">
      <section class="panel activity">
        <div class="panel-header">
          <div>
            <h2>Activité quotidienne</h2>
            <p>Inscriptions, pronostics et favoris par jour (UTC)</p>
          </div>
        </div>

        <div class="chart" aria-hidden="true">
          <div class="axis font-mono"><span v-for="tick in ticks" :key="tick">{{ numbers.format(tick) }}</span></div>
          <div class="plot">
            <div class="gridlines"><i v-for="tick in ticks" :key="tick" /></div>
            <div class="bars">
              <div v-for="day in overview.activity" :key="day.day" class="bar" :title="`${shortDate.format(new Date(day.day))} · ${day.registrations} inscriptions, ${day.predictions} pronostics, ${day.favorites} favoris`">
                <i v-for="item in series" :key="item.key" :class="item.key" :style="{ height: `${day[item.key] / max * 100}%` }" />
              </div>
            </div>
          </div>
          <div class="dates font-mono"><span v-for="day in dates" :key="day.day">{{ shortDate.format(new Date(day.day)) }}</span></div>
        </div>

        <dl class="period-totals">
          <div v-for="item in series" :key="item.key">
            <dt><i :class="item.key" />{{ item.label }}</dt>
            <dd class="font-mono">{{ numbers.format(overview.activity.reduce((sum, day) => sum + day[item.key], 0)) }}</dd>
          </div>
        </dl>

        <details class="daily-details">
          <summary>Données par jour</summary>
          <div class="daily-table">
            <table>
              <thead><tr><th scope="col">Jour (UTC)</th><th v-for="item in series" :key="item.key" scope="col">{{ item.label }}</th></tr></thead>
              <tbody>
                <tr v-for="day in overview.activity" :key="day.day">
                  <th scope="row">{{ shortDate.format(new Date(day.day)) }}</th>
                  <td v-for="item in series" :key="item.key">{{ numbers.format(day[item.key]) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section class="panel roles">
        <div class="panel-header">
          <div><h2>Répartition des rôles</h2><p>Sur l’ensemble des comptes</p></div>
        </div>
        <div class="role-chart" :style="{ '--admin-share': `${adminShare}%` }" aria-hidden="true">
          <div><strong class="font-display">{{ numbers.format(overview.accounts) }}</strong><span>comptes</span></div>
        </div>
        <dl class="role-counts">
          <div><dt><i class="admin-color" />Administrateurs</dt><dd class="font-mono">{{ numbers.format(overview.administrators) }}</dd></div>
          <div><dt><i class="member-color" />Membres</dt><dd class="font-mono">{{ numbers.format(memberCount) }}</dd></div>
        </dl>
        <NuxtLink :to="{ path: '/admin', query: { vue: 'comptes' } }" class="accounts-link">Gérer les comptes <span aria-hidden="true">↗</span></NuxtLink>
      </section>
    </div>
    <p class="freshness font-mono">Actualisé le {{ lastUpdated.format(new Date(overview.asOf)) }}</p>
  </div>
</template>

<style scoped>
.overview, .overview-grid { display: grid; gap: 18px; }
.metrics { margin: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.metric, .panel { border: 1px solid var(--border-subtle); background: var(--bg-surface); border-radius: 9px; }
.metric { padding: 18px 20px; }
.metric dt { font-weight: 650; color: var(--text-secondary); font-size: .83rem; }
.metric dd { margin: 0; }
.metric .metric-value { margin: 5px 0; color: var(--text-primary); font-size: clamp(2.4rem, 4vw, 3.75rem); line-height: .96; }
.metric-note { font-size: .73rem; color: var(--text-tertiary); }
.overview-grid { grid-template-columns: minmax(0, 2.4fr) minmax(240px, 1fr); align-items: start; }
.panel { padding: 22px; min-width: 0; }
.panel-header h2 { margin: 0; font-size: 1.65rem; line-height: 1.1; }
.panel-header p, .freshness { color: var(--text-tertiary); font-size: .78rem; margin: 5px 0 0; }
.chart { margin: 25px 0 18px; display: grid; gap: 8px; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: 172px auto; }
.axis, .gridlines { display: flex; flex-direction: column; justify-content: space-between; }
.axis { text-align: right; font-size: .65rem; line-height: 1; color: var(--text-tertiary); margin: -.33rem 0; }
.plot { position: relative; }
.gridlines, .bars { position: absolute; inset: 0; }
.gridlines i { border-top: 1px solid var(--border-subtle); }
.bars { display: flex; gap: clamp(1px, .34vw, 5px); padding: 0 2px 1px; }
.bar { display: flex; min-width: 0; flex: 1; flex-direction: column-reverse; }
.bar i { flex: none; }
.registrations, .admin-color { background: var(--chart-highlight); }
.predictions { background: var(--chart-bar); }
.favorites { background: var(--chart-negative); }
.member-color { background: var(--border-strong); }
.dates { grid-column: 2; display: flex; justify-content: space-between; color: var(--text-tertiary); font-size: .7rem; }
.period-totals, .role-counts { margin: 0; }
.period-totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 12px 0; border-top: 1px solid var(--border-subtle); }
.period-totals dt, .role-counts dt { display: flex; align-items: center; gap: 7px; color: var(--text-secondary); font-size: .79rem; }
.period-totals i, .role-counts i { width: 8px; height: 8px; border-radius: 2px; flex: none; }
.period-totals dd { margin: 3px 0 0 15px; font-size: 1.05rem; }
.role-chart { display: grid; place-items: center; height: 140px; width: 140px; margin: 21px auto 16px; border-radius: 50%; background: conic-gradient(var(--chart-highlight) var(--admin-share), var(--border-strong) 0); }
.role-chart div { display: grid; place-content: center; text-align: center; width: 116px; height: 116px; background: var(--bg-surface); border-radius: 50%; }
.role-chart strong { font-size: 2.5rem; line-height: .95; }
.role-chart span { font-size: .75rem; color: var(--text-tertiary); margin-top: 3px; }
.role-counts > div { display: flex; align-items: center; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border-subtle); }
.role-counts dd { margin: 0; font-size: .85rem; }
.accounts-link, summary { color: var(--accent); font-size: .79rem; font-weight: 650; }
.accounts-link { display: flex; justify-content: space-between; margin-top: 14px; }
.accounts-link:hover { text-decoration: underline; }
.daily-details { border-top: 1px solid var(--border-subtle); padding-top: 10px; }
summary { cursor: pointer; }
.daily-table { max-height: 220px; overflow: auto; margin-top: 12px; }
table { width: 100%; border-collapse: collapse; font-size: .74rem; }
th, td { padding: 6px 4px; text-align: right; border-bottom: 1px solid var(--border-subtle); }
th:first-child { text-align: left; }
.freshness { margin: 0; font-size: .67rem; text-align: right; }
@media (max-width: 850px) {
  .overview-grid { grid-template-columns: minmax(0, 1fr); }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 510px) {
  .metric, .panel { padding: 13px; }
  .metrics { gap: 8px; }
  .overview-grid { gap: 12px; }
  .chart { grid-template-rows: 135px auto; }
  .bars { gap: 1px; }
  .period-totals dt { font-size: .68rem; }
  .dates { font-size: .64rem; }
}
</style>
