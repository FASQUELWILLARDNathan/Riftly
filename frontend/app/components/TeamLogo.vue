<script setup lang="ts">
import { proxiedAssetUrl } from "~/api/client";
interface Props {
  name: string;
  logourl?: string | null;
  logodarkurl?: string | null;
  textlesslogourl?: string | null;
  textlesslogodarkurl?: string | null;
  size?: number;
  eager?: boolean;
}

const props = withDefaults(defineProps<Props>(), { size: 40 });

const theme = useThemeStore();
const position = ref(0);
const loaded = ref(false);
const image = ref<HTMLImageElement>();

const sources = computed(() => {
  const preferred = theme.theme === "dark"
    ? [props.textlesslogodarkurl, props.logodarkurl, props.textlesslogourl, props.logourl]
    : [props.textlesslogourl, props.logourl, props.textlesslogodarkurl, props.logodarkurl];
  return [...new Set(preferred.filter((value): value is string => !!value?.startsWith("/api/assets/assets/teams/")))];
});
const src = computed(() => proxiedAssetUrl(sources.value[position.value]));
const initials = computed(() => {
  const [first = "", ...rest] = props.name.trim().split(/\s+/);
  if (/^[A-Z0-9]{2,3}$/.test(first)) return first;
  return (rest.length ? [first, ...rest].slice(0, 3).map((word) => word.charAt(0)).join("") : first.slice(0, 2)).toUpperCase() || "—";
});
watch(sources, () => { position.value = 0; loaded.value = false; });

function settleImage(element = image.value) {
  if (!element?.complete || element !== image.value || element.getAttribute("src") !== src.value) return;
  loaded.value = element.naturalWidth > 0;
  if (!loaded.value) position.value++;
}

watch(image, settleImage, { flush: "post" });
onMounted(() => settleImage());

const needsChip = computed(() => loaded.value && theme.theme === "dark"
  && (sources.value[position.value] === props.logourl || sources.value[position.value] === props.textlesslogourl));
</script>

<template>
  <div class="team-logo" :class="{ chip: needsChip }" :style="{ '--team-logo-size': `${size}px` }">
    <span v-if="!loaded" class="placeholder font-display" aria-hidden="true"><slot name="placeholder">{{ initials }}</slot></span>
    <img
      v-if="src"
      :key="src"
      ref="image"
      :src="src"
      alt=""
      :width="size"
      :height="size"
      :class="{ loaded }"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      @load="settleImage($event.currentTarget as HTMLImageElement)"
      @error="settleImage($event.currentTarget as HTMLImageElement)"
    />
  </div>
</template>

<style scoped>
.team-logo {
  display: grid;
  place-items: center;
  position: relative;
  inline-size: var(--team-logo-size);
  max-inline-size: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
  overflow: hidden;
}

.team-logo img {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.team-logo img.loaded { opacity: 1; }

.team-logo.chip {
  background: var(--paper);
}

.team-logo.chip img { padding: 3px; }

.placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background: var(--bg-surface-raised);
  color: var(--accent-strong);
  font-size: clamp(.65rem, calc(var(--team-logo-size) * .32), 2.5rem);
  font-weight: 700;
  border-radius: var(--radius-sm);
}
</style>
