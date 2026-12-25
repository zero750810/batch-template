<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { NInput, NSelect, useMessage } from 'naive-ui'
import { currentPerson, photoMatch, alignLayer, type AlignHow, assetUrl, layerBox, medalMatch, selectedLayer, setLayerBox, setLayerImage, soloPerson, state } from '../store'
import { usePackageIn } from '../usePackageIn'
import Icon from './Icon.vue'
import Num from './Num.vue'
import TextStyleEditor from './TextStyleEditor.vue'

const message = useMessage()
const imgInput = ref<HTMLInputElement>()
const l = selectedLayer
const tl = computed(() => (l.value?.type === 'text' ? l.value : null))
const ml = computed(() => (l.value?.type === 'medal' ? l.value : null))

/** 跳到左邊「名單與照片」分頁的獎牌圖庫 */
async function gotoMedalLibrary() {
  state.tab = 'data'
  await nextTick()
  document.getElementById('medal-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** 「只調這個人」時，這個面板只能改這個人的東西；大家共用的版型設定一律收起來 */
const solo = computed(() => !!soloPerson.value)
/** 這一層能不能單獨調位置與大小（照片框、獎牌組） */
const movable = computed(() => !solo.value || l.value?.type === 'photo' || l.value?.type === 'medal')
const box = computed(() => (l.value ? layerBox(l.value) : null))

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
const { givePhoto } = usePackageIn()
const photoInput = ref<HTMLInputElement>()
async function onPhoto(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (currentPerson.value) await givePhoto(currentPerson.value.id, f)
}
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
    <p v-if="!l && solo" class="text-[12px] leading-relaxed text-muted" data-testid="solo-shared-note">正在只調整一個人：點畫面上的照片或獎牌區來調。版面大小是大家共用的，要改請按上方橫幅的「結束」。</p>

    <template v-else-if="!l">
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
        <span v-if="solo" class="truncate text-[13px] font-bold">{{ l.name }}</span>
        <n-input v-else size="small" :value="l.name" data-testid="layer-name" @update:value="(v: string) => (l!.name = v)" />
      </div>

      <div class="section-title">位置與大小</div>
      <template v-if="movable">
      <div class="mb-2" data-testid="align-row">
        <span class="field-label">對齊畫面</span>
        <div class="inline-flex overflow-hidden rounded-md border border-line bg-white">
          <button v-for="a in aligns" :key="a.how" class="grid h-7 w-8 place-items-center border-r border-line text-muted last:border-r-0 hover:bg-accent-soft hover:text-ink" :title="a.tip" :aria-label="a.tip" :data-testid="`align-${a.how}`" @click="alignLayer(l!, a.how)">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path :d="a.line" /><rect v-bind="a.box" rx="1" /></svg>
          </button>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <Num label="左邊距離" :value="box!.x" @update:value="(v) => setLayerBox(l!, 'x', v)" testid="prop-x" />
        <Num label="上方距離" :value="box!.y" @update:value="(v) => setLayerBox(l!, 'y', v)" testid="prop-y" />
        <Num label="寬" :value="box!.width" :min="1" @update:value="(v) => setLayerBox(l!, 'width', v)" testid="prop-w" />
        <Num label="高" :value="box!.height" :min="1" @update:value="(v) => setLayerBox(l!, 'height', v)" testid="prop-h" />
        <Num v-if="!solo" label="旋轉角度" :value="l.rotation" :step="1" suffix="度" @update:value="(v) => (l!.rotation = v)" />
      </div>
      <p v-if="solo" class="mt-2 text-[12px] leading-relaxed text-muted" data-testid="solo-shared-note">這裡的數字只改這個人（寬高一起等比縮放）。其他設定是大家共用的，要改請按上方橫幅的「結束」。</p>
      </template>
      <p v-else class="text-[12px] leading-relaxed text-muted" data-testid="solo-shared-note">這一層是大家共用的，「只調這個人」時不能改。要改請按上方橫幅的「結束」。</p>

      <template v-if="l.type === 'image' && !solo">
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
        <template v-if="currentPerson">
          <button class="btn mb-3" data-testid="person-photo" @click="photoInput?.click()"><Icon name="upload" :size="15" />{{ photoMatch.byPerson[currentPerson.id] ? '換照片' : '選照片' }}：{{ currentPerson.name }}</button>
          <input ref="photoInput" type="file" accept="image/png,image/webp,image/jpeg" class="hidden" @change="onPhoto" />
        </template>
        <p v-if="!solo" class="text-[12px] leading-relaxed text-muted">每個人會換成自己的照片。照片在這個框裡等比縮放、貼齊框的下緣置中，所以框的下緣要放在彩帶底下，才會被彩帶蓋住。<br /><br />想只改某一個人的位置或大小：打開上方的「只調這個人」。</p>
      </template>

      <template v-else-if="tl && !solo">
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

      <template v-else-if="ml && !solo">
        <div class="section-title">獎牌圖</div>
        <div class="rounded-lg border border-line bg-white p-3 text-[13px]" data-testid="medal-library-status">
          <template v-if="state.template.medals.length">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold">已放入 {{ state.template.medals.length }} 張</span>
              <span v-if="medalMatch.missing.length" class="chip chip-warn">{{ medalMatch.missing.length }} 種獎找不到圖</span>
              <span v-else-if="state.headers.length" class="chip chip-ok">全部對得上</span>
            </div>
          </template>
          <p v-else class="text-[12px] leading-relaxed text-muted">還沒放獎牌圖。一個獎一張圖，檔名就是獎項名稱（例如「卓越金獎.png」）。</p>
          <button class="btn btn-sm mt-2" data-testid="goto-medal-library" @click="gotoMedalLibrary">
            <Icon name="image" :size="13" />{{ state.template.medals.length ? '管理獎牌圖' : '放獎牌圖' }}
          </button>
        </div>

        <div class="section-title">排列</div>
        <div class="grid grid-cols-2 gap-2">
          <Num label="每列最多幾顆" :value="ml.maxPerRow" :min="1" :precision="0" testid="medal-per-row" @update:value="(v) => (ml!.maxPerRow = Math.round(v))" />
          <Num label="獎牌間距" :value="ml.gap" :min="0" @update:value="(v) => (ml!.gap = v)" />
          <Num label="單顆最大高度" :value="ml.maxHeight" :min="10" class="col-span-2" testid="medal-max-h" @update:value="(v) => (ml!.maxHeight = v)" />
        </div>
        <p class="mt-2 text-[12px] leading-relaxed text-muted">獎牌圖照原本的長寬比、整組用同樣的高度，依數量自動分列、每列置中、整組在框內上下置中，縮放到放得下為止（高度不會超過最大高度）。例如 9 顆、每列最多 5 顆會排成 5＋4。</p>

        <details class="mt-4 rounded-lg border border-line bg-white" data-testid="medal-advanced">
        <summary class="cursor-pointer px-3 py-2 text-[13px] font-bold">進階設定：找不到獎牌圖時用</summary>
        <div class="space-y-3 p-3">
          <p class="text-[12px] text-muted">名單上的獎項在圖庫裡找不到圖時，會用內建的金框深底，把獎項名稱畫在上面（單行，放不下會自動縮小）。</p>
          <div class="grid grid-cols-2 gap-2">
            <Num label="備用獎牌寬" :value="ml.medal.width" :min="20" :precision="0" @update:value="(v) => (ml!.medal.width = v)" />
            <Num label="備用獎牌高" :value="ml.medal.height" :min="20" :precision="0" @update:value="(v) => (ml!.medal.height = v)" />
            <Num label="水平位置（中心，%）" :value="pct(ml.medal.name.cx)" :precision="1" :step="1" @update:value="(v) => (ml!.medal.name.cx = v / 100)" />
            <Num label="垂直位置（中心，%）" :value="pct(ml.medal.name.cy)" :precision="1" :step="1" @update:value="(v) => (ml!.medal.name.cy = v / 100)" />
            <Num label="文字框寬（%）" :value="pct(ml.medal.name.w)" :precision="1" :step="1" @update:value="(v) => (ml!.medal.name.w = v / 100)" />
            <Num label="文字框高（%）" :value="pct(ml.medal.name.h)" :precision="1" :step="1" @update:value="(v) => (ml!.medal.name.h = v / 100)" />
          </div>
          <TextStyleEditor :st="ml.medal.name.style" hide-vertical />
        </div>
        </details>
      </template>
    </template>
  </aside>
</template>
