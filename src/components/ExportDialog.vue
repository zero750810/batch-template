<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NModal, NProgress, NSlider } from 'naive-ui'
import { exportZip, supportsWebp, type ExportFormat } from '../core/export'
import { issuesState } from '../issuesStore'
import { assets, people, state } from '../store'
import Icon from './Icon.vue'

const show = defineModel<boolean>('show', { required: true })

const webpOk = ref(true)
const format = ref<ExportFormat>('webp')
const quality = ref(0.9)
const phase = ref<'idle' | 'running' | 'done' | 'cancelled' | 'error'>('idle')
const done = ref(0)
const total = ref(0)
const current = ref('')
const seconds = ref(0)
const zipBlob = ref<Blob | null>(null)
const errorText = ref('')
let cancelled = false

watch(show, (v) => {
  if (!v) return
  webpOk.value = supportsWebp()
  if (!webpOk.value && format.value === 'webp') format.value = 'jpg'
  if (phase.value !== 'running') phase.value = 'idle'
})

const percent = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0))
const sizeLabel = computed(() => `${state.template.width} × ${state.template.height}`)

function download() {
  if (!zipBlob.value) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(zipBlob.value)
  a.download = '批次套版-圖片.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

async function start() {
  phase.value = 'running'
  cancelled = false
  done.value = 0
  total.value = people.value.length
  zipBlob.value = null
  const t0 = performance.now()
  try {
    const blob = await exportZip({
      format: format.value,
      quality: quality.value,
      template: state.template,
      people: people.value,
      assets,
      overrides: state.overrides,
      onProgress: (d, t, name) => { done.value = d; total.value = t; current.value = name },
      isCancelled: () => cancelled,
    })
    seconds.value = (performance.now() - t0) / 1000
    if (!blob) { phase.value = 'cancelled'; return }
    zipBlob.value = blob
    phase.value = 'done'
    download()
  } catch (e) {
    console.error(e)
    errorText.value = (e as Error).message
    phase.value = 'error'
  }
}
function cancel() { cancelled = true }
function close() { if (phase.value !== 'running') show.value = false }
</script>

<template>
  <n-modal :show="show" :mask-closable="phase !== 'running'" :close-on-esc="phase !== 'running'" @update:show="(v: boolean) => (v ? null : close())">
    <div class="w-[480px] rounded-2xl bg-panel p-6 shadow-2xl" data-testid="export-dialog">
      <div class="mb-1 flex items-center justify-between">
        <h2 class="text-[17px] font-bold">匯出全部圖片</h2>
        <button v-if="phase !== 'running'" class="btn btn-sm btn-icon border-transparent bg-transparent" @click="close"><Icon name="close" :size="16" /></button>
      </div>
      <p class="text-[13px] text-muted">共 {{ people.length }} 張，每張 {{ sizeLabel }} 像素，打包成一個 zip 檔，檔名是「編號-姓名」。</p>

      <template v-if="phase === 'idle' || phase === 'cancelled' || phase === 'error'">
        <div class="section-title">圖片格式</div>
        <div class="grid grid-cols-3 gap-2">
          <button v-for="f in ([['webp', 'WebP', '檔案最小，建議'], ['jpg', 'JPG', '相容性最好'], ['png', 'PNG', '無損，檔案很大']] as const)" :key="f[0]" class="rounded-lg border px-3 py-2 text-left transition" :class="[format === f[0] ? 'border-accent bg-accent-soft' : 'border-line bg-white hover:border-[#cfc6b0]', f[0] === 'webp' && !webpOk ? 'opacity-40' : '']" :disabled="f[0] === 'webp' && !webpOk" :data-testid="`fmt-${f[0]}`" @click="format = f[0]">
            <div class="font-bold">{{ f[1] }}</div>
            <div class="text-[11px] text-muted">{{ f[2] }}</div>
          </button>
        </div>
        <p v-if="!webpOk" class="mt-2 rounded-md bg-[#fbe4dc] px-3 py-2 text-[12px] text-danger">這個瀏覽器不支援輸出 WebP，已自動改用 JPG。想用 WebP 請改用 Chrome、Edge 或 Firefox。</p>
        <template v-if="format !== 'png'">
          <div class="section-title">畫質　<span class="font-normal text-ink">{{ Math.round(quality * 100) }}%</span></div>
          <n-slider v-model:value="quality" :min="0.5" :max="1" :step="0.01" :tooltip="false" data-testid="quality" />
          <p class="mt-1 text-[12px] text-muted">預設 90%，肉眼幾乎看不出差別。數字越高檔案越大、越慢。</p>
        </template>
        <p v-if="issuesState.list.length" class="mt-4 rounded-md bg-accent-soft px-3 py-2 text-[12px]">目前還有 {{ issuesState.list.length }} 個問題（缺照片、文字太長等），仍然可以匯出，但那幾張可能不好看。</p>
        <p v-if="phase === 'cancelled'" class="mt-3 text-[13px] text-muted">已取消。</p>
        <p v-if="phase === 'error'" class="mt-3 text-[13px] text-danger">匯出失敗：{{ errorText }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn" @click="close">關閉</button>
          <button class="btn btn-primary" data-testid="export-start" @click="start"><Icon name="download" :size="15" />開始匯出</button>
        </div>
      </template>

      <template v-else-if="phase === 'running'">
        <div class="mt-6" data-testid="export-progress">
          <n-progress type="line" :percentage="percent" :height="14" :show-indicator="false" processing color="#94560c" />
          <div class="mt-2 flex justify-between text-[13px]"><span class="tabular-nums">{{ done }} / {{ total }}</span><span class="max-w-[300px] truncate text-muted">{{ current }}</span></div>
          <p class="mt-3 text-[12px] text-muted">請先不要關掉這個分頁。圖片很大時會花一點時間。</p>
        </div>
        <div class="mt-5 flex justify-end"><button class="btn" data-testid="export-cancel" @click="cancel">取消</button></div>
      </template>

      <template v-else-if="phase === 'done'">
        <div class="mt-5 rounded-xl border border-line bg-white px-4 py-6 text-center" data-testid="export-done">
          <div class="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-[#e1f0de] text-ok"><Icon name="check" :size="22" /></div>
          <div class="font-bold">已完成，共 {{ total }} 張</div>
          <div class="mt-1 text-[12px] text-muted">用了 {{ seconds.toFixed(1) }} 秒，zip 約 {{ ((zipBlob?.size ?? 0) / 1048576).toFixed(1) }} MB。瀏覽器應該已經開始下載。</div>
        </div>
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn" @click="download">再下載一次</button>
          <button class="btn btn-primary" @click="close">完成</button>
        </div>
      </template>
    </div>
  </n-modal>
</template>
