<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { loadDemo } from '../core/demo'
import { state, templateFromFile, withBusy } from '../store'
import Icon from './Icon.vue'

const emit = defineEmits<{ blank: [] }>()
const message = useMessage()
const busy = ref(false)
const fileInput = ref<HTMLInputElement>()

async function demo() {
  busy.value = true
  try {
    await loadDemo()
    state.tab = 'layers'
  } catch (e) {
    console.error(e)
    message.error('載入示範失敗')
  } finally {
    busy.value = false
  }
}
async function onTemplateFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  try {
    const text = await f.text()
    await withBusy('正在載入模板檔…', () => templateFromFile(text))
    message.success('已載入模板檔')
  } catch (err) {
    message.error((err as Error).message)
  }
}

const steps = [
  { n: 1, t: '放模板', d: '把設計師給的分層圖放進來：背景、前景彩帶、活動名、Logo。再加一個「照片框」放人像、幾個「文字」放姓名職稱、一個「獎牌組」放獎牌。' },
  { n: 2, t: '放名單、照片與獎牌圖', d: '拖入 Excel 名單，再把已經去背的人像照片、設計師做好的獎牌圖一次全部拖進來。照片檔名用「編號-姓名」、獎牌圖檔名用「獎項名稱」就會自動對上。' },
  { n: 3, t: '檢查並下載', d: '用上方的選單換人看看效果，檢查有沒有缺照片、名字太長。沒問題就按「匯出全部」，拿到一個 zip。' },
]
</script>

<template>
  <div class="absolute inset-0 z-20 grid place-items-center overflow-auto bg-[#241f18]/95 p-8" data-testid="welcome">
    <div class="w-full max-w-[880px]">
      <div class="mb-2 text-[13px] tracking-[0.2em] text-gold">批次套版</div>
      <h1 class="font-['Noto_Serif_TC'] text-[34px] font-black leading-tight text-[#f7efdb]">一張設計好的版型，<br />依名單變成每個人的頒獎圖</h1>
      <p class="mt-3 max-w-[560px] text-[14px] leading-relaxed text-[#bdb29c]">給活動行政用：不用開設計軟體，不用一張一張改。也能拿來做證書、榜單。所有檔案只在你的瀏覽器裡處理，不會上傳到任何地方。</p>
      <ol class="mt-8 grid grid-cols-3 gap-4">
        <li v-for="s in steps" :key="s.n" class="rounded-xl border border-white/10 bg-white/[0.04] p-4">
          <div class="mb-2 flex items-center gap-2"><span class="grid h-6 w-6 place-items-center rounded-full bg-gold text-[12px] font-bold text-[#2a1d08]">{{ s.n }}</span><span class="font-bold text-[#f7efdb]">{{ s.t }}</span></div>
          <p class="text-[13px] leading-relaxed text-[#bdb29c]">{{ s.d }}</p>
        </li>
      </ol>
      <div class="mt-8 flex flex-wrap items-center gap-3">
        <button class="btn btn-gold !h-11 !px-6 !text-[15px]" :disabled="busy" data-testid="load-demo" @click="demo"><Icon name="image" :size="17" />{{ busy ? '正在產生示範素材…' : '載入示範，先玩玩看' }}</button>
        <button class="btn btn-dark !h-11" data-testid="start-blank" @click="emit('blank')">從空白開始</button>
        <button class="btn btn-dark !h-11" @click="fileInput?.click()"><Icon name="upload" :size="16" />載入之前存的模板檔</button>
        <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="onTemplateFile" />
      </div>
    </div>
  </div>
</template>
