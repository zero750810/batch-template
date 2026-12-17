<script setup lang="ts">
import { computed, ref } from 'vue'
import { NInput, NSelect, useMessage } from 'naive-ui'
import type { MedalLayer, SlotSpec } from '../core/types'
import { alignLayer, type AlignHow, addAssetFile, assetInfo, assetUrl, selectedLayer, setLayerImage, state } from '../store'
import Icon from './Icon.vue'
import Num from './Num.vue'
import TextStyleEditor from './TextStyleEditor.vue'

const message = useMessage()
const imgInput = ref<HTMLInputElement>()
const bgInput = ref<HTMLInputElement>()
const l = selectedLayer
const tl = computed(() => (l.value?.type === 'text' ? l.value : null))
const ml = computed(() => (l.value?.type === 'medal' ? l.value : null))

const typeLabel = computed(() => (l.value ? ({ image: '圖片', photo: '照片框', text: '文字', medal: '獎牌組' })[l.value.type] : ''))
const bindOptions = computed(() => [
  { label: '不綁欄位（固定文字）', value: '' },
  ...(state.headers.length
    ? state.headers.map((h) => ({ label: `名單欄位：${h}`, value: h }))
    : [{ label: '先到「名單與照片」放名單，這裡就會出現欄位', value: '__hint', disabled: true }]),
])
function onBind(v: string) {
  const t = tl.value
  if (!t) return
  t.bind = v || null
  // 名稱還是預設的「文字」「文字 2」就改成欄位名，圖層清單才分得出來
  if (v && /^文字( \d+)?$/.test(t.name)) t.name = v
}

async function onImage(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f || !l.value) return
  try { await setLayerImage(l.value.id, f) } catch { message.error('這張圖片讀不進來，請用 PNG、WebP 或 JPG') }
}
async function onMedalBg(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f || !ml.value) return
  try {
    const id = await addAssetFile(f, f.name)
    const info = assetInfo(id)!
    ml.value.medal.bgAssetId = id
    ml.value.medal.height = Math.round((ml.value.medal.width * info.height) / info.width)
  } catch { message.error('這張圖片讀不進來') }
}
const slots = (m: MedalLayer): { key: 'top' | 'bottom' | 'tag'; label: string; slot: SlotSpec }[] => [
  { key: 'top', label: '上行文字（編號對應「上行」欄）', slot: m.medal.top },
  { key: 'bottom', label: '下行文字（「下行」欄）', slot: m.medal.bottom },
  { key: 'tag', label: '小標籤（「小標籤」欄，空白就不畫）', slot: m.medal.tag },
]
const aligns: { how: AlignHow; tip: string; line: string; box: Record<string, number> }[] = [
  { how: 'left', tip: '靠左（貼齊畫面左邊）', line: 'M2 2v12', box: { x: 4, y: 4, width: 8, height: 3.5 } },
  { how: 'hcenter', tip: '水平置中', line: 'M8 2v12', box: { x: 3.5, y: 4.5, width: 9, height: 3 } },
  { how: 'right', tip: '靠右（貼齊畫面右邊）', line: 'M14 2v12', box: { x: 4, y: 4, width: 8, height: 3.5 } },
  { how: 'top', tip: '靠上（貼齊畫面上方）', line: 'M2 2h12', box: { x: 4, y: 4, width: 3.5, height: 8 } },
  { how: 'vcenter', tip: '垂直置中', line: 'M2 8h12', box: { x: 4.5, y: 3.5, width: 3, height: 9 } },
  { how: 'bottom', tip: '靠下（貼齊畫面下方）', line: 'M2 14h12', box: { x: 4, y: 4, width: 3.5, height: 8 } },
]
const pct = (v: number) => Math.round(v * 1000) / 10
</script>

<template>
  <aside class="scroll-thin h-full w-[320px] shrink-0 overflow-auto border-l border-line bg-panel p-4" data-testid="props-panel">
    <template v-if="!l">
      <div class="section-title !mt-0">版面大小</div>
      <div class="grid grid-cols-2 gap-2">
        <Num label="寬（像素）" :value="state.template.width" :min="100" :max="8000" :precision="0" testid="canvas-w" @update:value="(v) => (state.template.width = v)" />
        <Num label="高（像素）" :value="state.template.height" :min="100" :max="8000" :precision="0" testid="canvas-h" @update:value="(v) => (state.template.height = v)" />
      </div>
      <p class="mt-2 text-[12px] leading-relaxed text-muted">匯出的每張圖就是這個大小。改大小不會自動縮放已經放好的圖層。</p>
      <div class="mt-6 rounded-lg border border-line bg-white p-3 text-[12px] leading-relaxed text-muted">
        <div class="mb-1 flex items-center gap-1.5 font-bold text-ink"><Icon name="hand" :size="14" />小提醒</div>
        在畫面上點一個東西，這裡就會出現它的設定。拖拉可以移動，拖角落可以縮放，上方的圓點可以旋轉；鍵盤方向鍵可以微調 1 像素（加 Shift 是 10 像素）。
      </div>
    </template>

    <template v-else>
      <div class="mb-3 flex items-center gap-2">
        <span class="chip">{{ typeLabel }}</span>
        <n-input size="small" :value="l.name" data-testid="layer-name" @update:value="(v: string) => (l!.name = v)" />
      </div>

      <div class="section-title">位置與大小</div>
      <div v-if="!state.solo || l.type === 'photo' || l.type === 'medal'" class="mb-2" data-testid="align-row">
        <span class="field-label">對齊畫面</span>
        <div class="inline-flex overflow-hidden rounded-md border border-line bg-white">
          <button v-for="a in aligns" :key="a.how" class="grid h-7 w-8 place-items-center border-r border-line text-muted last:border-r-0 hover:bg-accent-soft hover:text-ink" :title="a.tip" :aria-label="a.tip" :data-testid="`align-${a.how}`" @click="alignLayer(l!, a.how)">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path :d="a.line" /><rect v-bind="a.box" rx="1" /></svg>
          </button>
        </div>
      </div>
      <p v-else class="mb-2 text-[12px] text-muted">「只調這個人」時，只有照片框和獎牌組可以對齊畫面。</p>
      <div class="grid grid-cols-2 gap-2">
        <Num label="左邊距離" :value="l.x" @update:value="(v) => (l!.x = v)" testid="prop-x" />
        <Num label="上方距離" :value="l.y" @update:value="(v) => (l!.y = v)" testid="prop-y" />
        <Num label="寬" :value="l.width" :min="1" @update:value="(v) => (l!.width = v)" testid="prop-w" />
        <Num label="高" :value="l.height" :min="1" @update:value="(v) => (l!.height = v)" testid="prop-h" />
        <Num label="旋轉角度" :value="l.rotation" :step="1" suffix="度" @update:value="(v) => (l!.rotation = v)" />
      </div>

      <template v-if="l.type === 'image'">
        <div class="section-title">圖片</div>
        <div v-if="l.assetId" class="checker mb-2 grid h-28 place-items-center overflow-hidden rounded-lg border border-line">
          <img :src="assetUrl(l.assetId)" class="max-h-full max-w-full object-contain" alt="" />
        </div>
        <button class="btn" @click="imgInput?.click()"><Icon name="upload" :size="15" />{{ l.assetId ? '換一張圖片' : '選擇圖片' }}</button>
        <input ref="imgInput" type="file" accept="image/png,image/webp,image/jpeg" class="hidden" @change="onImage" />
        <p class="mt-2 text-[12px] text-muted">這張圖每個人都一樣（背景、彩帶、活動名、Logo 等）。</p>
      </template>

      <template v-else-if="l.type === 'photo'">
        <div class="section-title">人像照片</div>
        <p class="text-[12px] leading-relaxed text-muted">每個人會換成自己的照片。照片在這個框裡等比縮放、貼齊框的下緣置中，所以框的下緣要放在彩帶底下，才會被彩帶蓋住。<br /><br />想只改某一個人的位置或大小：打開上方的「只調這個人」。</p>
      </template>

      <template v-else-if="tl">
        <div class="section-title">內容</div>
        <span class="field-label">文字來源</span>
        <n-select size="small" :options="bindOptions" :value="tl.bind ?? ''" data-testid="bind-select" @update:value="onBind" />
        <p v-if="!state.headers.length" class="mt-1.5 text-[12px] text-muted">還沒有名單。<button class="text-accent underline" data-testid="goto-data" @click="state.tab = 'data'">到「名單與照片」放名單</button>，這裡就能選欄位。</p>
        <div v-if="!tl.bind" class="mt-2">
          <span class="field-label">固定文字（每個人都一樣）</span>
          <n-input type="textarea" size="small" :autosize="{ minRows: 2, maxRows: 5 }" :value="tl.text" data-testid="text-input" @update:value="(v: string) => (tl!.text = v)" />
        </div>
        <p v-else class="mt-2 text-[12px] text-muted">每個人會顯示名單裡「{{ tl.bind }}」那一欄的內容。</p>
        <div class="section-title">文字樣式</div>
        <TextStyleEditor :st="tl.style" />
      </template>

      <template v-else-if="ml">
        <div class="section-title">排列</div>
        <div class="grid grid-cols-2 gap-2">
          <Num label="每列最多幾顆" :value="ml.maxPerRow" :min="1" :precision="0" testid="medal-per-row" @update:value="(v) => (ml!.maxPerRow = Math.round(v))" />
          <Num label="獎牌間距" :value="ml.gap" :min="0" @update:value="(v) => (ml!.gap = v)" />
          <Num label="單顆最大寬度" :value="ml.maxSize" :min="10" class="col-span-2" @update:value="(v) => (ml!.maxSize = v)" />
        </div>
        <p class="mt-2 text-[12px] leading-relaxed text-muted">獎牌依數量自動分列、每列置中、整組在框內上下置中，縮放到放得下為止（不會超過最大寬度）。例如 9 顆、每列最多 5 顆會排成 5＋4；只有 1 顆時會放大置中。</p>

        <details class="mt-4 rounded-lg border border-line bg-white" data-testid="medal-advanced">
        <summary class="cursor-pointer px-3 py-2 text-[13px] font-bold">進階設定：獎牌樣式（底圖、文字位置與字型）</summary>
        <div class="p-3">
        <div class="mb-2 flex items-center gap-2">
          <button class="btn btn-sm" @click="bgInput?.click()"><Icon name="upload" :size="14" />{{ ml.medal.bgAssetId ? '換底圖' : '上傳獎牌底圖' }}</button>
          <button v-if="ml.medal.bgAssetId" class="btn btn-sm" @click="ml!.medal.bgAssetId = null">改用內建樣式</button>
          <input ref="bgInput" type="file" accept="image/png,image/webp,image/jpeg" class="hidden" @change="onMedalBg" />
        </div>
        <p class="mb-2 text-[12px] text-muted">{{ ml.medal.bgAssetId ? '目前使用你上傳的底圖。' : '目前使用內建的圓角膠囊金框深底。' }}</p>
        <div class="grid grid-cols-2 gap-2">
          <Num label="獎牌設計寬" :value="ml.medal.width" :min="20" :precision="0" @update:value="(v) => (ml!.medal.width = v)" />
          <Num label="獎牌設計高" :value="ml.medal.height" :min="20" :precision="0" @update:value="(v) => (ml!.medal.height = v)" />
        </div>
        <details v-for="s in slots(ml)" :key="s.key" class="mt-3 rounded-lg border border-line bg-white" :open="s.key === 'top'">
          <summary class="cursor-pointer px-3 py-2 text-[13px] font-bold">{{ s.label }}</summary>
          <div class="space-y-3 border-t border-line p-3">
            <div class="grid grid-cols-2 gap-2">
              <Num label="水平位置（中心，%）" :value="pct(s.slot.cx)" :precision="1" :step="1" @update:value="(v) => (s.slot.cx = v / 100)" />
              <Num label="垂直位置（中心，%）" :value="pct(s.slot.cy)" :precision="1" :step="1" @update:value="(v) => (s.slot.cy = v / 100)" />
              <Num label="文字框寬（%）" :value="pct(s.slot.w)" :precision="1" :step="1" @update:value="(v) => (s.slot.w = v / 100)" />
              <Num label="文字框高（%）" :value="pct(s.slot.h)" :precision="1" :step="1" @update:value="(v) => (s.slot.h = v / 100)" />
            </div>
            <div v-if="s.key === 'tag'">
              <span class="field-label">文字底板顏色（留空就不畫底板）</span>
              <n-input size="small" :value="s.slot.plate ?? ''" placeholder="例如 #6b5426" @update:value="(v: string) => (s.slot.plate = v.trim() || null)" />
            </div>
            <TextStyleEditor :st="s.slot.style" hide-vertical />
          </div>
        </details>
        </div>
        </details>
      </template>
    </template>
  </aside>
</template>
