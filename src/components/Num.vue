<script setup lang="ts">
import { NInputNumber } from 'naive-ui'
import { onBeforeUnmount } from 'vue'

const props = withDefaults(defineProps<{ label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; precision?: number; testid?: string }>(), { step: 1, precision: 1 })
const emit = defineEmits<{ 'update:value': [v: number] }>()
// 存進去的數字也四捨五入到顯示的位數，避免出現 1382.39999999999
function commit(v: number | null) {
  if (v === null || Number.isNaN(v)) return
  // 超出範圍的不收（例：清空寬度會變 0，整張畫面空白而且存起來了）；打到一半的數字也不會先套用
  if ((props.min !== undefined && v < props.min) || (props.max !== undefined && v > props.max)) return
  const k = 10 ** props.precision
  emit('update:value', Math.round(v * k) / k)
}

// 邊打邊生效：停止輸入 0.35 秒就套用（不必按 Enter 或點別處）
let timer: number | undefined
onBeforeUnmount(() => clearTimeout(timer)) // 取消選取後，打到一半的數字不要再套用
function onRaw(e: Event) {
  const el = e.target as HTMLInputElement
  if (!(el instanceof HTMLInputElement)) return
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const t = el.value.trim()
    if (t === '' || t === '-' || t.endsWith('.')) return
    const v = Number(t)
    if (!Number.isNaN(v)) commit(v)
  }, 350)
}
</script>

<template>
  <label class="block min-w-0" @input="onRaw">
    <span class="field-label">{{ label }}</span>
    <n-input-number size="small" :value="Math.round(value * 10 ** precision) / 10 ** precision" :min="min" :max="max" :step="step" :precision="precision" :show-button="false" :update-value-on-input="true" :data-testid="testid" @update:value="commit" @blur="commit(+($event.target as HTMLInputElement).value)">
      <template v-if="suffix" #suffix><span class="text-[11px] text-muted">{{ suffix }}</span></template>
    </n-input-number>
  </label>
</template>
