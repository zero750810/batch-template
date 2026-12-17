<script setup lang="ts">
import { NColorPicker } from 'naive-ui'
import type { Paint } from '../core/types'
import Num from './Num.vue'

const props = defineProps<{ paint: Paint; label?: string }>()

function setKind(k: 'solid' | 'gradient') {
  const p = props.paint
  if (k === p.kind) return
  if (k === 'gradient') Object.assign(p, { kind: 'gradient', from: p.kind === 'solid' ? p.color : '#fff3bf', to: '#e2a52f', angle: 90 })
  else Object.assign(p, { kind: 'solid', color: p.kind === 'gradient' ? p.from : '#ffffff' })
}
</script>

<template>
  <div>
    <span class="field-label">{{ label ?? '顏色' }}</span>
    <div class="mb-2 inline-flex overflow-hidden rounded-md border border-line text-[12px]">
      <button class="px-3 py-1" :class="paint.kind === 'solid' ? 'bg-accent text-white' : 'bg-white'" @click="setKind('solid')">純色</button>
      <button class="px-3 py-1" :class="paint.kind === 'gradient' ? 'bg-accent text-white' : 'bg-white'" data-testid="paint-gradient" @click="setKind('gradient')">漸層</button>
    </div>
    <div v-if="paint.kind === 'solid'">
      <n-color-picker size="small" :value="paint.color" :show-alpha="false" :modes="['hex']" @update:value="(v: string) => (paint as any).color = v" />
    </div>
    <div v-else class="grid grid-cols-2 gap-2">
      <div><span class="field-label">起點色</span><n-color-picker size="small" :value="paint.from" :show-alpha="false" :modes="['hex']" @update:value="(v: string) => (paint as any).from = v" /></div>
      <div><span class="field-label">終點色</span><n-color-picker size="small" :value="paint.to" :show-alpha="false" :modes="['hex']" @update:value="(v: string) => (paint as any).to = v" /></div>
      <Num label="方向（0 左到右，90 上到下）" :value="paint.angle" :step="5" :precision="0" suffix="度" class="col-span-2" @update:value="(v) => ((paint as any).angle = v)" />
    </div>
  </div>
</template>
