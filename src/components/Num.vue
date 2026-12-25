<script setup lang="ts">
import { NInputNumber } from 'naive-ui'

const props = withDefaults(defineProps<{ label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; precision?: number; testid?: string }>(), { step: 1, precision: 1 })
const emit = defineEmits<{ 'update:value': [v: number] }>()
// 存進去的數字也四捨五入到顯示的位數，避免出現 1382.39999999999
function commit(v: number | null) {
  if (v === null || Number.isNaN(v)) return
  const k = 10 ** props.precision
  emit('update:value', Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, Math.round(v * k) / k)))
}
// 清空就離開：保留原本的數字（空字串轉數字會變成 0）
function onBlur(e: Event) {
  clearTimeout(timer)
  const t = (e.target as HTMLInputElement).value.trim()
  if (t !== '') commit(Number(t))
}

// 邊打邊生效：停止輸入 0.35 秒就套用（不必按 Enter 或點別處）
let timer: number | undefined
function onRaw(e: Event) {
  const el = e.target as HTMLInputElement
  if (!(el instanceof HTMLInputElement)) return
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const t = el.value.trim()
    if (t === '' || t === '-' || t.endsWith('.')) return
    const v = Number(t)
    // 打到一半、還超出範圍的數字先不套用，離開欄位時才收進範圍
    if (v >= (props.min ?? -Infinity) && v <= (props.max ?? Infinity)) commit(v)
  }, 350)
}
</script>

<template>
  <label class="block min-w-0" @input="onRaw">
    <span class="field-label">{{ label }}</span>
    <n-input-number size="small" :value="Math.round(value * 10 ** precision) / 10 ** precision" :min="min" :max="max" :step="step" :precision="precision" :show-button="false" :update-value-on-input="true" :data-testid="testid" @update:value="commit" @blur="onBlur">
      <template v-if="suffix" #suffix><span class="text-[11px] text-muted">{{ suffix }}</span></template>
    </n-input-number>
  </label>
</template>
