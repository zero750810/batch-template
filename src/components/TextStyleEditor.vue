<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NColorPicker, NSelect, NSwitch, useMessage } from 'naive-ui'
import { BUILTIN_FONTS, type TextStyle } from '../core/types'
import { addFont, state } from '../store'
import Num from './Num.vue'
import PaintEditor from './PaintEditor.vue'

const props = defineProps<{ st: TextStyle; hideVertical?: boolean }>()
const message = useMessage()
const fontInput = ref<HTMLInputElement>()

const fontOptions = computed(() => [
  ...BUILTIN_FONTS.map((f) => ({ label: f.label, value: f.family })),
  ...state.template.fonts.map((f) => ({ label: `${f.name}（上傳）`, value: f.family })),
])
const weights = [{ label: '一般', value: 400 }, { label: '粗體', value: 700 }, { label: '特粗', value: 900 }]

async function onFont(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  try {
    const m = await addFont(f)
    await nextTick() // 存字型的期間版型可能整個換新，等 st 換成新的那份
    props.st.fontFamily = m.family
    message.success(`已加入字型「${f.name}」`)
  } catch {
    message.error('這個字型檔讀不進來，請用 ttf、otf、woff2 或 woff')
  }
}
function toggleStroke(v: boolean) { props.st.stroke = v ? { color: '#3a2209', width: 6 } : null }
function toggleShadow(v: boolean) { props.st.shadow = v ? { color: 'rgba(0,0,0,0.5)', blur: 10, offsetX: 0, offsetY: 4 } : null }
</script>

<template>
  <div class="space-y-3">
    <div>
      <span class="field-label">字型</span>
      <n-select size="small" :options="fontOptions" :value="st.fontFamily" data-testid="font-select" @update:value="(v: string) => (st.fontFamily = v)" />
      <button class="btn btn-sm mt-1.5" @click="fontInput?.click()">上傳字型檔（ttf / otf / woff2）</button>
      <input ref="fontInput" type="file" accept=".ttf,.otf,.woff,.woff2,font/*" class="hidden" data-testid="font-input" @change="onFont" />
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div><span class="field-label">粗細</span><n-select size="small" :options="weights" :value="st.fontWeight" @update:value="(v: 400 | 700 | 900) => (st.fontWeight = v)" /></div>
      <Num testid="font-size" label="字級" :value="st.fontSize" :min="4" :step="2" :precision="0" @update:value="(v) => (st.fontSize = v)" />
    </div>
    <PaintEditor :paint="st.fill" />
    <div>
      <span class="field-label">左右對齊</span>
      <div class="inline-flex overflow-hidden rounded-md border border-line text-[12px]">
        <button v-for="a in [['left', '靠左'], ['center', '置中'], ['right', '靠右']] as const" :key="a[0]" class="px-2.5 py-1" :class="st.align === a[0] ? 'bg-accent text-white' : 'bg-white'" @click="st.align = a[0]">{{ a[1] }}</button>
      </div>
    </div>
    <details class="rounded-lg border border-line bg-white" data-testid="text-advanced">
      <summary class="cursor-pointer px-3 py-2 text-[13px] font-bold">進階設定（描邊、陰影、字距…）</summary>
      <div class="space-y-3 border-t border-line p-3">
      <Num label="字太長時，最小縮到" :value="st.minFontSize" :min="4" :step="2" :precision="0" @update:value="(v) => (st.minFontSize = v)" />
    <div>
      <label class="flex items-center justify-between"><span class="field-label !mb-0">描邊</span><n-switch size="small" :value="!!st.stroke" @update:value="toggleStroke" /></label>
      <div v-if="st.stroke" class="mt-2 grid grid-cols-2 gap-2">
        <div><span class="field-label">顏色</span><n-color-picker size="small" :value="st.stroke.color" :show-alpha="false" :modes="['hex']" @update:value="(v: string) => (st.stroke!.color = v)" /></div>
        <Num label="粗細" :value="st.stroke.width" :min="0" :step="1" @update:value="(v) => (st.stroke!.width = v)" />
      </div>
    </div>
    <div>
      <label class="flex items-center justify-between"><span class="field-label !mb-0">陰影</span><n-switch size="small" :value="!!st.shadow" @update:value="toggleShadow" /></label>
      <div v-if="st.shadow" class="mt-2 grid grid-cols-3 gap-2">
        <div class="col-span-3"><span class="field-label">顏色</span><n-color-picker size="small" :value="st.shadow.color" :show-alpha="true" :modes="['rgb']" @update:value="(v: string) => (st.shadow!.color = v)" /></div>
        <Num label="模糊" :value="st.shadow.blur" :min="0" @update:value="(v) => (st.shadow!.blur = v)" />
        <Num label="左右偏移" :value="st.shadow.offsetX" @update:value="(v) => (st.shadow!.offsetX = v)" />
        <Num label="上下偏移" :value="st.shadow.offsetY" @update:value="(v) => (st.shadow!.offsetY = v)" />
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div>
        <span class="field-label">上下對齊</span>
        <div class="inline-flex overflow-hidden rounded-md border border-line text-[12px]">
          <button v-for="a in [['top', '靠上'], ['middle', '置中'], ['bottom', '靠下']] as const" :key="a[0]" class="px-2.5 py-1" :class="st.valign === a[0] ? 'bg-accent text-white' : 'bg-white'" @click="st.valign = a[0]">{{ a[1] }}</button>
        </div>
      </div>
      <Num label="字距" :value="st.letterSpacing" :step="1" @update:value="(v) => (st.letterSpacing = v)" />
      <Num label="行距（倍數）" :value="st.lineHeight" :min="0.5" :step="0.05" :precision="2" @update:value="(v) => (st.lineHeight = v)" />
    </div>
    <label v-if="!hideVertical" class="flex items-center justify-between">
      <span class="text-[13px]">直排（一個字一行）</span>
      <n-switch size="small" :value="st.vertical" data-testid="vertical-switch" @update:value="(v: boolean) => (st.vertical = v)" />
    </label>
      </div>
    </details>
  </div>
</template>
