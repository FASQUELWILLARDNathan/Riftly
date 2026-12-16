<script setup lang="ts">
import { adminApi, roleLabel, type AdminAccount, type AdminAction, type AdminOverview, type AdminPage, type AdminPeriod, type AuditEntry } from "@/api/admin";
import { ApiError, type UserRole } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

useSeoMeta({ title: "Administration - RiftData", robots: "noindex, nofollow" });

const route = useRoute();
const auth = useAuthStore();
const navigation = [
  { view: "statistiques", label: "Vue d’ensemble" },
  { view: "comptes", label: "Comptes" },
  { view: "journal", label: "Journal d’audit" },
] as const;
const view = computed(() => route.query.vue === "comptes" || route.query.vue === "journal" ? route.query.vue : "statistiques");
const periods = [7, 30, 90] as const;
const days = ref<AdminPeriod>(30);
const search = ref("");
const appliedSearch = ref("");
const role = ref<UserRole | "">("");
const accountsPage = ref(1);
const auditPage = ref(1);
const overview = shallowRef<AdminOverview>();
const accounts = shallowRef<AdminPage<AdminAccount>>();
const audit = shallowRef<AdminPage<AuditEntry>>();
const listing = computed(() => view.value === "comptes" ? accounts.value : audit.value);
const loading = ref(true);
const authorized = ref(false);
const access = ref<401 | 403 | null>(null);
const error = ref(false);
const notice = ref("");
const pending = shallowRef<{ account: AdminAccount; action: AdminAction }>();
const saving = ref(false);
const actionError = ref<string | null>(null);
const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
let requestId = 0;

function showAccessError(status: 401 | 403) {
  access.value = status;
  authorized.value = false;
  overview.value = undefined;
  accounts.value = undefined;
  audit.value = undefined;
  pending.value = undefined;
  notice.value = "";
  if (status === 401) auth.setUser(null);
  else if (auth.isAdmin && auth.user) auth.setUser({ ...auth.user, role: "MEMBER" });
}

async function load() {
  const id = ++requestId;
  const tab = view.value;
  loading.value = true;
  error.value = false;
  try {
    if (tab === "statistiques") {
      const { data } = await adminApi.overview(days.value);
      if (id !== requestId) return;
      overview.value = data;
    } else if (tab === "comptes") {
      const { data } = await adminApi.accounts(accountsPage.value, appliedSearch.value, role.value);
      if (id !== requestId) return;
      accounts.value = data;
      accountsPage.value = data.page;
    } else {
      const { data } = await adminApi.audit(auditPage.value);
      if (id !== requestId) return;
      audit.value = data;
      auditPage.value = data.page;
    }
    access.value = null;
    authorized.value = true;
  } catch (cause) {
    if (id !== requestId) return;
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) showAccessError(cause.status);
    else error.value = true;
  } finally {
    if (id === requestId) loading.value = false;
  }
}

function changePeriod(period: AdminPeriod) {
  if (days.value === period) return;
  days.value = period;
  void load();
}

function filterAccounts() {
  appliedSearch.value = search.value.trim();
  accountsPage.value = 1;
  void load();
}

function changePage(page: number) {
  if (view.value === "comptes") accountsPage.value = page;
  else auditPage.value = page;
  void load();
}

function ask(account: AdminAccount, action: AdminAction) {
  notice.value = "";
  actionError.value = null;
  pending.value = { account, action };
}

async function confirm(password: string) {
  if (!pending.value || saving.value) return;
  const { account, action } = pending.value;
  saving.value = true;
  actionError.value = null;
  try {
    const { data } = await adminApi.applyAction(account.id, action, password);
    pending.value = undefined;
    notice.value = action.type === "change-role" ? `Rôle de ${account.username} mis à jour.` :
      data.revokedSessions ? `Sessions de ${account.username} révoquées (${data.revokedSessions}).` :
      `${account.username} n’a aucune session active.`;
    await load();
  } catch (cause) {
    if (cause instanceof ApiError && (cause.status === 401 || (cause.status === 403 && cause.message === "Accès réservé à l’administration."))) {
      showAccessError(cause.status);
    } else {
      actionError.value = cause instanceof ApiError && cause.status < 500 ? cause.message : "L’action n’a pas pu être enregistrée. Réessayez.";
    }
  } finally {
    saving.value = false;
  }
}

function refreshRestoredPage(event: PageTransitionEvent) {
  if (event.persisted) void load();
}

watch(view, () => { notice.value = ""; void load(); });
onMounted(() => {
  void load();
  window.addEventListener("pageshow", refreshRestoredPage);
});
onBeforeUnmount(() => {
  requestId++;
  window.removeEventListener("pageshow", refreshRestoredPage);
});
</script>

<template>
  <section class="admin">
    <header class="admin-header">
      <div>
        <h1>Administration<span>.</span></h1>
        <p>Statistiques de la plateforme et gestion des accès</p>
      </div>
      <div v-if="authorized && view === 'statistiques'" class="periods" role="group" aria-label="Période d’activité">
        <button v-for="period in periods" :key="period" type="button" :aria-pressed="days === period" @click="changePeriod(period)">{{ period }} jours</button>
      </div>
    </header>

    <nav v-if="authorized" class="admin-nav" aria-label="Administration">
      <NuxtLink v-for="tab in navigation" :key="tab.view" :to="{ path: '/admin', query: tab.view === 'statistiques' ? {} : { vue: tab.view } }"
        :aria-current="view === tab.view ? 'page' : undefined">{{ tab.label }}</NuxtLink>
    </nav>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <DataState v-if="loading" message="Chargement de l’espace d’administration…" loading />
    <DataState v-else-if="error" message="Impossible de charger les données d’administration." error @retry="load" />
    <section v-else-if="access" class="admin-panel access">
      <h2>{{ access === 401 ? 'Connectez-vous' : 'Accès réservé' }}</h2>
      <p>{{ access === 401 ? 'Une session administrateur est nécessaire pour ouvrir cet espace.' : 'Votre compte ne dispose pas des droits nécessaires.' }}</p>
      <NuxtLink v-if="access === 401" class="admin-button accent-button" :to="{ path: '/connexion', query: { redirect: '/admin' } }">Se connecter</NuxtLink>
      <NuxtLink v-else class="admin-button" to="/">Retour à l’accueil</NuxtLink>
    </section>
    <AdminOverview v-else-if="view === 'statistiques' && overview" :overview="overview" />

    <section v-else-if="view === 'comptes' && accounts" class="admin-panel">
      <div class="panel-head">
        <div><h2>Comptes utilisateurs</h2><p>{{ accounts.total }} {{ accounts.total === 1 ? 'compte trouvé' : 'comptes trouvés' }}</p></div>
        <form class="filters" @submit.prevent="filterAccounts">
          <label><span>Nom ou adresse e-mail</span><input v-model="search" type="search" maxlength="120" placeholder="Rechercher un compte" /></label>
          <label><span>Rôle</span><select v-model="role" @change="filterAccounts">
            <option value="">Tous les rôles</option><option value="ADMIN">Administrateur</option><option value="MEMBER">Membre</option>
          </select></label>
          <button type="submit" class="admin-button accent-button">Rechercher</button>
        </form>
      </div>
      <p v-if="!accounts.items.length" class="empty">Aucun compte ne correspond à la recherche.</p>
      <div v-else class="table-scroll" tabindex="0" role="region" aria-label="Liste des comptes">
        <table>
          <thead><tr><th scope="col">Compte</th><th scope="col">Rôle</th><th scope="col">Inscription</th><th scope="col">Pronostics</th><th scope="col">Favoris</th><th scope="col">Sessions valides</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="account in accounts.items" :key="account.id">
              <th scope="row">
                <div class="account">
                  <span class="account-avatar font-display" :class="{ privileged: account.role === 'ADMIN' }" aria-hidden="true">{{ account.username.slice(0, 1).toUpperCase() }}</span>
                  <div><strong>{{ account.username }}</strong><small>{{ account.email }}</small></div>
                </div>
              </th>
              <td><span class="role" :class="{ privileged: account.role === 'ADMIN' }">{{ roleLabel[account.role] }}</span></td>
              <td>{{ date.format(new Date(account.createdAt)) }}</td>
              <td class="font-mono">{{ account._count.predictions }}</td>
              <td class="font-mono">{{ account._count.favorites }}</td>
              <td class="font-mono"><span v-if="account._count.sessions" class="live-count">{{ account._count.sessions }}</span><span v-else>0</span></td>
              <td>
                <span v-if="account.id === auth.user?.id" class="muted">Votre compte</span>
                <div v-else-if="auth.isAdmin" class="row-actions">
                  <button type="button" class="admin-button" :aria-label="`Modifier le rôle de ${account.username}`" @click="ask(account, { type: 'change-role', role: account.role === 'ADMIN' ? 'MEMBER' : 'ADMIN' })">Modifier le rôle</button>
                  <button v-if="account._count.sessions" type="button" class="text-action" :aria-label="`Révoquer les sessions de ${account.username}`" @click="ask(account, { type: 'revoke-sessions' })">Révoquer</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="view === 'journal' && audit" class="admin-panel">
      <div class="panel-head"><div><h2>Journal d’audit</h2><p>Changements de rôle et révocations de sessions</p></div></div>
      <p v-if="!audit.items.length" class="empty">Aucune action administrative enregistrée.</p>
      <div v-else class="table-scroll" tabindex="0" role="region" aria-label="Actions administratives">
        <table>
          <thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col">Auteur</th><th scope="col">Compte concerné</th><th scope="col">Sessions révoquées</th></tr></thead>
          <tbody>
            <tr v-for="entry in audit.items" :key="entry.id">
              <td>{{ dateTime.format(new Date(entry.createdAt)) }}</td>
              <th scope="row">
                {{ entry.action === 'ROLE_CHANGED' ? 'Changement de rôle' : 'Révocation de sessions' }}
                <small v-if="entry.previousRole && entry.newRole">{{ roleLabel[entry.previousRole] }} → {{ roleLabel[entry.newRole] }}</small>
              </th>
              <td>{{ entry.actorName ?? 'Initialisation serveur' }}</td>
              <td>{{ entry.targetName }}</td>
              <td class="font-mono">{{ entry.revokedSessions }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <nav v-if="!loading && !error && !access && view !== 'statistiques' && listing && listing.total > listing.pageSize" class="pagination" aria-label="Pagination">
      <button type="button" class="admin-button" :disabled="listing.page === 1" @click="changePage(listing.page - 1)">← Précédent</button>
      <span class="font-mono">Page {{ listing.page }} / {{ Math.ceil(listing.total / listing.pageSize) }}</span>
      <button type="button" class="admin-button" :disabled="listing.page * listing.pageSize >= listing.total" @click="changePage(listing.page + 1)">Suivant →</button>
    </nav>

    <AdminAccountDialog v-if="pending" v-bind="pending" :saving="saving" :error="actionError" @close="pending = undefined" @confirm="confirm" />
  </section>
</template>

<style scoped>
.admin { max-width: 1160px; margin: 0 auto; display: grid; gap: 16px; }
.admin-header { position: relative; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 17px; padding: 27px 30px; border: 1px solid var(--border-strong); border-radius: 9px; overflow: hidden; background: repeating-linear-gradient(125deg, transparent 0 25px, color-mix(in srgb, var(--accent) 8%, transparent) 25px 26px), radial-gradient(ellipse at 98% 130%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 68%), var(--bg-surface-raised); }
.admin-header h1 { margin: 0; font-size: clamp(2.6rem, 5vw, 4.65rem); line-height: .96; }
.admin-header h1 span { color: var(--accent-strong); }
.admin-header p { color: var(--text-secondary); font-size: .88rem; margin: 9px 0 0; }
.periods { display: flex; gap: 3px; border: 1px solid var(--border-strong); border-radius: 7px; padding: 3px; background: var(--bg-base); }
.periods button { border: 0; background: transparent; padding: 7px 10px; border-radius: 4px; cursor: pointer; color: var(--text-secondary); font: inherit; font-size: .75rem; font-weight: 650; }
.periods button[aria-pressed="true"] { background: var(--bg-hover); color: var(--accent-strong); }
.admin-nav { display: flex; flex-wrap: wrap; gap: 4px 20px; border-bottom: 1px solid var(--border-subtle); }
.admin-nav a { font-size: .88rem; color: var(--text-secondary); padding: 9px 4px 10px; border-bottom: 2px solid transparent; margin-bottom: -1px; font-weight: 650; }
.admin-nav a:hover, .admin-nav a[aria-current="page"] { color: var(--accent-strong); }
.admin-nav a[aria-current="page"] { border-color: var(--accent); }
.admin-panel { min-width: 0; border: 1px solid var(--border-subtle); border-radius: 9px; background: var(--bg-surface); }
.admin-panel h2 { font-size: 1.75rem; margin: 0; }
.admin-panel p { margin: 4px 0 0; color: var(--text-tertiary); font-size: .82rem; }
.panel-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px; padding: 18px 22px; }
.filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 9px; }
.filters label { display: grid; gap: 4px; color: var(--text-secondary); font-size: .75rem; }
.filters input, .filters select, .admin-button { font: inherit; font-size: .8rem; color: var(--text-primary); background: var(--bg-base); border: 1px solid var(--border-strong); border-radius: 5px; padding: 7px 10px; min-height: 34px; }
.admin-button { display: inline-flex; align-items: center; cursor: pointer; white-space: nowrap; }
.admin-button:hover { border-color: var(--accent); }
.admin-button:disabled { opacity: .5; cursor: default; }
.accent-button { background: var(--accent-strong); color: var(--bg-base); font-weight: 700; border-color: var(--accent-strong); }
.table-scroll { overflow: auto; }
table { border-collapse: collapse; width: 100%; text-align: left; font-size: .82rem; }
th, td { padding: 12px clamp(8px, 1.15vw, 17px); border-top: 1px solid var(--border-subtle); }
thead th { background: var(--bg-surface-raised); font-size: .75rem; color: var(--text-secondary); white-space: nowrap; }
td { color: var(--text-secondary); }
.account { display: flex; align-items: center; gap: 9px; }
.account > div { min-width: 0; overflow-wrap: anywhere; }
.account-avatar { width: 32px; height: 32px; display: grid; flex: none; place-items: center; border-radius: 7px; background: var(--bg-hover); color: var(--text-secondary); font-size: 1.1rem; }
small { display: block; color: var(--text-tertiary); font-size: .73rem; font-weight: 400; margin-top: 3px; }
.role { display: inline-block; font-size: .71rem; padding: 4px 7px; border-radius: 4px; background: var(--bg-surface-raised); color: var(--text-secondary); }
.privileged { background: color-mix(in srgb, var(--accent) 16%, var(--bg-surface)); color: var(--accent-strong); }
.live-count { color: var(--accent-strong); }
.row-actions, .pagination { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.text-action { background: transparent; border: none; cursor: pointer; color: var(--accent); font: inherit; padding: 7px 3px; }
.text-action:hover { text-decoration: underline; }
.muted { color: var(--text-tertiary); }
.pagination { justify-content: flex-end; gap: 10px; font-size: .75rem; }
.notice { margin: 0; color: var(--text-primary); background: var(--bg-surface-raised); border: 1px solid var(--border-strong); border-radius: 5px; padding: 9px 14px; font-size: .85rem; }
.admin-panel .empty { margin: 0; padding: 18px 22px; border-top: 1px solid var(--border-subtle); }
.access { padding: 22px; }
.access .admin-button { margin-top: 14px; }
@media (max-width: 680px) {
  .admin-header { padding: 17px; }
  .admin { gap: 12px; }
  .panel-head { padding: 13px; }
  .filters { width: 100%; }
  .filters label:first-child { flex: 1 1 170px; }
  .filters input { width: 100%; }
  th, td { padding: 9px; }
}
</style>
