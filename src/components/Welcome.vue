<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { loadDemo } from '../core/demo'
import { AI_PROMPT } from '../site'
import { state, templateFromFile, withBusy } from '../store'
import { copyText, usePackageIn } from '../usePackageIn'
import Icon from './Icon.vue'

const emit = defineEmits<{ blank: [] }>()
const message = useMessage()
const { takeList } = usePackageIn()
const busy = ref(false)
const copied = ref(false)
const over = ref(false)
const packInput = ref<HTMLInputElement>()
const fileInput = ref<HTMLInputElement>()

async function copy() {
  copied.value = await copyText(AI_PROMPT)
  if (!copied.value) message.error('這個瀏覽器不讓網頁複製，請自己選取文字')
  else setTimeout(() => (copied.value = false), 3000)
}
function onPack(e: Event) {
  const el = e.target as HTMLInputElement
  const files = [...(el.files ?? [])]
  el.value = ''
  void takeList(files)
}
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
</script>

<template>
  <div class="absolute inset-0 z-20 grid place-items-center overflow-auto bg-[#241f18] p-8" data-testid="welcome">
    <div class="w-full max-w-[920px]">
      <h1 class="font-['Noto_Serif_TC'] text-[34px] font-black leading-tight text-[#f7efdb]">一張設計好的版型，<br />依名單變成每個人的頒獎圖</h1>
      <p class="mt-3 text-[14px] leading-relaxed text-[#cdc2ab]">檔案只在你的瀏覽器裡處理，不會上傳到任何地方。</p>

      <ol class="mt-8 grid grid-cols-2 gap-4">
        <li class="flex flex-col rounded-xl border border-white/15 bg-white/[0.05] p-5">
          <div class="flex items-center gap-2.5"><span class="grid h-6 w-6 place-items-center rounded-full bg-gold text-[12px] font-bold text-[#2a1d08]">1</span><h2 class="text-[16px] font-bold text-[#f7efdb]">請你的 AI 準備</h2></div>
          <p class="mt-2 text-[13px] leading-relaxed text-[#cdc2ab]">把這句話貼給你平常用的 AI，它會帶你把圖、名單和照片做成一包。</p>
          <p class="mt-3 flex-1 select-all rounded-lg bg-black/30 p-3 text-[13px] leading-relaxed text-[#f7efdb]" data-testid="ai-prompt">{{ AI_PROMPT }}</p>
          <div class="mt-3 flex items-center gap-4">
            <button class="btn btn-gold !h-10 !px-5 !text-[14px]" data-testid="copy-prompt" @click="copy"><Icon :name="copied ? 'check' : 'copy'" :size="16" />{{ copied ? '已複製' : '複製這句話' }}</button>
            <a class="text-[12px] text-[#cdc2ab] underline hover:text-white" href="./ai.md" download="批次套版-給AI的說明書.md">AI 打不開網址？給它說明書</a>
          </div>
        </li>
        <li class="flex flex-col rounded-xl border border-white/15 bg-white/[0.05] p-5">
          <div class="flex items-center gap-2.5"><span class="grid h-6 w-6 place-items-center rounded-full bg-gold text-[12px] font-bold text-[#2a1d08]">2</span><h2 class="text-[16px] font-bold text-[#f7efdb]">把整包放進來</h2></div>
          <p class="mt-2 text-[13px] leading-relaxed text-[#cdc2ab]">馬上看到每個人的圖，要處理的排最前面，沒問題就下載。</p>
          <button
            class="mt-3 flex min-h-[132px] flex-1 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed transition"
            :class="over ? 'border-gold bg-gold/15' : 'border-white/30 hover:border-gold hover:bg-white/[0.04]'"
            data-testid="welcome-package" @click="packInput?.click()" @dragover="over = true" @dragleave="over = false" @drop="over = false"
          >
            <Icon name="upload" :size="26" class="text-gold" />
            <span class="text-[14px] font-bold text-[#f7efdb]">拖到這裡，或點一下選檔</span>
            <span class="text-[12px] text-[#cdc2ab]">zip 或解開後的資料夾</span>
          </button>
          <input ref="packInput" type="file" accept=".zip,application/zip" class="hidden" data-testid="welcome-package-input" @change="onPack" />
        </li>
      </ol>

      <div class="mt-6 flex flex-wrap items-center gap-3">
        <span class="text-[13px] text-[#cdc2ab]">不用 AI，自己來：</span>
        <button class="btn btn-dark" :disabled="busy" data-testid="load-demo" @click="demo"><Icon name="image" :size="15" />{{ busy ? '正在準備…' : '先看示範' }}</button>
        <button class="btn btn-dark" data-testid="start-blank" @click="emit('blank')">從空白開始</button>
        <button class="btn btn-dark" @click="fileInput?.click()">載入模板檔</button>
        <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="onTemplateFile" />
      </div>
    </div>
  </div>
</template>
