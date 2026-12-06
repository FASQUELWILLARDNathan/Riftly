<script setup lang="ts">
import { proxiedAssetUrl } from "~/api/client";

const props = withDefaults(defineProps<{ label: string; code: string; icon?: string | null; iconDark?: string | null; size?: number }>(), { size: 33 });
const theme = useThemeStore();
const failed = ref(false);
const loaded = ref(false);
const source = computed(() => theme.theme === "dark"
  ? proxiedAssetUrl(props.iconDark) ?? proxiedAssetUrl(props.icon)
  : proxiedAssetUrl(props.icon) ?? proxiedAssetUrl(props.iconDark));
watch(source, () => { failed.value = false; loaded.value = false; });
</script>

<template>
  <span class="league-mark" :class="`league-${code}`" :style="{ '--mark-size': `${size}px` }" aria-hidden="true">
    <span v-if="!loaded">{{ code === "first-stand" ? "FST" : label }}</span>
    <img v-if="source && !failed" :src="source" alt="" width="26" height="26" loading="lazy"
      :class="{ loaded }" @load="loaded = true" @error="failed = true">
  </span>
</template>

<style scoped>
.league-mark { display: inline-grid; position: relative; place-items: center; width: var(--mark-size); height: var(--mark-size); flex: 0 0 auto; background: var(--bg-surface-raised); color: var(--text-primary); border: 1px solid var(--border-strong); font: 800 .85rem/1 var(--font-display); letter-spacing: .01em; text-transform: uppercase; }
.league-mark img { position: absolute; inset: 14.5%; width: 71%; height: 71%; opacity: 0; object-fit: contain; }
.league-mark img.loaded { opacity: 1; }
.league-worlds, .league-cblol { font-size: .69rem; }
.league-worlds { min-inline-size: 34px; }
</style>
