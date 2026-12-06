<script setup lang="ts">
import { onMounted } from "vue";
import { useRuntimeConfig } from "#imports";
import { configureApi } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";

configureApi(useRuntimeConfig().public.apiBase);

const auth = useAuthStore();
const theme = useThemeStore();

useHead(() => ({
  htmlAttrs: { lang: "fr" },
  meta: [
    { name: "theme-color", content: theme.theme === "light" ? "#f8f1fc" : "#130b20" },
    { property: "og:site_name", content: "RiftData" },
    { property: "og:locale", content: "fr_FR" },
  ],
}));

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
