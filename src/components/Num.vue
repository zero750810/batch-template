<script setup lang="ts">
import { NInputNumber } from 'naive-ui'

withDefaults(defineProps<{ label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; precision?: number; testid?: string }>(), { step: 1, precision: 1 })
defineEmits<{ 'update:value': [v: number] }>()
</script>

<template>
  <label class="block min-w-0">
    <span class="field-label">{{ label }}</span>
    <n-input-number size="small" :value="value" :min="min" :max="max" :step="step" :precision="precision" :show-button="false" :data-testid="testid" @update:value="(v: number | null) => v !== null && $emit('update:value', v)">
      <template v-if="suffix" #suffix><span class="text-[11px] text-muted">{{ suffix }}</span></template>
    </n-input-number>
  </label>
</template>
