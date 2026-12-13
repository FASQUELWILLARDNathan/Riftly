<script setup lang="ts">
import { onMounted } from "vue";
import { useRuntimeConfig } from "#imports";
import { configureApi } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { canonicalUrl } from "#shared/utils/seo";

configureApi(useRuntimeConfig().public.apiBase);

const auth = useAuthStore();
const theme = useThemeStore();
const route = useRoute();
const canonical = computed(() => {
  const path = route.path.replace(/\/+$/, "") || "/";
  if (path === "/connexion" || path === "/profil" || path.startsWith("/profil/")) return undefined;
  const url = new URL(canonicalUrl(path));
  if (["/equipes", "/joueurs"].includes(path) && Object.keys(route.query).length === 1) {
    const page = route.query.page;
    if (typeof page === "string" && /^[1-9]\d*$/.test(page) && Number(page) > 1 && Number.isSafeInteger(Number(page))) {
      url.searchParams.set("page", page);
    }
  }
  return url.href;
});

useHead(() => ({
  htmlAttrs: { lang: "fr" },
  link: canonical.value ? [{ rel: "canonical", href: canonical.value }] : [],
  meta: [
    { name: "theme-color", content: theme.theme === "light" ? "#f8f1fc" : "#130b20" },
    { property: "og:site_name", content: "RiftData" },
    { property: "og:locale", content: "fr_FR" },
  ],
}));
useSeoMeta({ ogUrl: canonical, ogType: "website" });

onMounted(() => {
  theme.restore();
  auth.checkSession();
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
