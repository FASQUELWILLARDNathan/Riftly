<script setup lang="ts">
import { useId } from "vue";
import type { Option } from "~/api/esports";

const props = withDefaults(defineProps<{ label: string; options: Option[]; modelValue?: string; all?: string }>(), { all: "Tous" });
const emit = defineEmits<{ 'update:modelValue': [value: string | undefined] }>();
const labelId = useId();
const interactive = ref(false);
const selection = computed({ get: () => props.modelValue ?? "", set: (value) => emit("update:modelValue", value || undefined) });
onMounted(() => { interactive.value = true; });
</script>

<template>
  <label class="field">
    <span :id="labelId">{{ label }}</span>
    <select v-model="selection" class="filter-input" :aria-labelledby="labelId" :disabled="!interactive">
      <option value="">{{ all }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
  </label>
</template>
