<script setup lang="ts">
import { computed, ref } from 'vue'
import { NDropdown, NSelect, NSwitch, useDialog, useMessage } from 'naive-ui'
import { issueCount, issuesState } from '../issuesStore'
import { usePackageIn } from '../usePackageIn'
import { editTemplate, resetOverrides, showWall, withBusy, clearEvent, leaveEvent, track, currentPerson, gotoPerson, hasOverride, people, photoMatch, state, templateFromFile, templateToFile } from '../store'
import Icon from './Icon.vue'

defineProps<{ home: boolean; picking: boolean }>()
const emit = defineEmits<{ export: [] }>()
const message = useMessage()
const dialog = useDialog()
const fileInput = ref<HTMLInputElement>()
const packInput = ref<HTMLInputElement>()
const { takeList, givePhoto } = usePackageIn()
const photoInput = ref<HTMLInputElement>()
function onPhoto(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  if (currentPerson.value) void givePhoto(currentPerson.value.id, f)
}
async function switchEvent() {
  if (await leaveEvent()) return
  dialog.warning({
    title: '剛剛的變動沒有存到',
    content: '瀏覽器空間不夠，或是存不進去。現在離開，沒存到的部分會不見。可以先留在這一場，用「匯出全部」或「下載模板檔」留一份。',
    // 亮起來的是安全的那顆，手快按下去也不會掉東西
    positiveText: '留在這一場',
    negativeText: '仍要離開',
    onNegativeClick: () => { void leaveEvent(true) },
  })
}
const hasPhotoLayer = computed(() => state.template.layers.some((l) => l.type === 'photo'))
function onPack(e: Event) {
  const el = e.target as HTMLInputElement
  const files = [...(el.files ?? [])]
  el.value = ''
  void takeList(files)
}

const options = computed(() => people.value.map((p) => ({ label: `${p.id}　${p.name}${hasOverride(p.id) ? '　（有單獨調整）' : ''}`, value: p.id })))
const idx = computed(() => people.value.findIndex((p) => p.id === currentPerson.value?.id))

function step(d: number) {
  const n = people.value.length
  if (!n) return
  gotoPerson(people.value[(idx.value + d + n) % n].id)
}
function mostMedals() {
  const best = [...people.value].sort((a, b) => b.awards.length - a.awards.length)[0]
  if (best) gotoPerson(best.id)
}
function longestName() {
  const best = [...people.value].sort((a, b) => [...b.name].length - [...a.name].length)[0]
  if (best) gotoPerson(best.id)
}
function noPhoto() {
  const miss = photoMatch.value.missing
  if (!miss.length) return message.success('每個人都有照片')
  const after = miss.find((id) => people.value.findIndex((p) => p.id === id) > idx.value)
  gotoPerson(after ?? miss[0])
}

const steps = computed(() => {
  const hasLayers = state.template.layers.length > 0
  const hasData = people.value.length > 0 && photoMatch.value.missing.length < people.value.length
  const issues = issueCount.value
  return [
    { n: 1, label: '放模板', done: hasLayers, tab: 'layers' as const },
    { n: 2, label: '放名單與照片', done: hasData, tab: 'data' as const },
    { n: 3, label: '檢查並下載', done: hasLayers && hasData && issuesState.checked && issues === 0, tab: 'issues' as const },
  ]
})

const menu = [
  { label: '下載模板檔', key: 'save' },
  { label: '載入模板檔', key: 'load' },
]
async function onMenu(key: string) {
  if (key === 'save') {
    const text = await templateToFile()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = '批次套版模板.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    message.success('已下載模板檔（圖片和字型都包在裡面）')
  } else fileInput.value?.click()
}
async function onTemplateFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  try {
    await track(withBusy('正在載入模板檔…', async () => templateFromFile(await f.text())))
    message.success('已載入模板檔')
  } catch (err) {
    message.error((err as Error).message)
  }
}
function restart() {
  dialog.warning({
    title: `把「${state.eventName}」清空重做？`,
    content: '這一場的模板、名單、照片和單人微調都會被清掉，而且無法復原。其他場活動不受影響。建議先按「下載模板檔」留一份備份。',
    positiveText: '清除全部',
    negativeText: '先不要',
    onPositiveClick: async () => { await clearEvent(); message.success('已清除') },
  })
}

const canWall = computed(() => people.value.length > 0 && state.template.layers.length > 0)
function gotoStep(tab: 'layers' | 'data' | 'issues') {
  if (tab === 'issues' && canWall.value) return showWall()
  editTemplate()
  state.tab = tab
}
const activeStep = computed(() => (state.view === 'wall' || state.focus ? 'issues' : state.tab))
const canExport = computed(() => people.value.length > 0 && state.template.layers.length > 0)
</script>

<template>
  <header class="shrink-0" :inert="!!state.busy">
    <div class="flex h-12 items-center gap-6 bg-chrome px-4 text-[#efe7d4]">
      <div class="flex items-center gap-2.5">
        <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2c261d" stroke="#e9c46a" stroke-opacity=".5" /><rect x="7" y="6" width="12" height="16" rx="2" fill="none" stroke="#e9c46a" stroke-width="2" /><rect x="13" y="10" width="12" height="16" rx="2" fill="#e9c46a" /></svg>
        <span class="text-[15px] font-bold tracking-wide whitespace-nowrap">批次套版</span>
      </div>
      <div v-if="!picking" class="-ml-3 flex min-w-0 items-center gap-2">
        <span aria-hidden="true" class="text-white/40">/</span>
        <span class="max-w-52 min-w-[5em] truncate text-[14px] font-bold text-gold" :title="state.eventName" data-testid="event-current">{{ state.eventName }}</span>
        <button class="btn btn-sm btn-dark shrink-0" data-testid="event-switch" @click="switchEvent">換一場活動</button>
      </div>
      <nav v-if="!home && !picking" class="flex items-center gap-1" aria-label="步驟">
        <template v-for="(s, i) in steps" :key="s.n">
          <button class="flex items-center gap-2 rounded-md px-2.5 py-1 text-[13px] transition hover:bg-white/10" :class="activeStep === s.tab ? 'bg-white/10' : ''" :data-testid="`step-${s.n}`" :title="s.label" :aria-label="s.label" @click="gotoStep(s.tab)">
            <span class="grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold" :class="s.done ? 'bg-gold text-[#2a1d08]' : 'border border-white/30 text-white/70'">
              <Icon v-if="s.done" name="check" :size="12" />
              <template v-else>{{ s.n }}</template>
            </span>
            <span class="hidden whitespace-nowrap min-[1200px]:inline" :class="s.done ? 'text-white' : 'text-white/70'">{{ s.label }}</span>
          </button>
          <span v-if="i < steps.length - 1" class="h-px w-5 bg-white/20" />
        </template>
      </nav>
      <div v-if="!home && !picking" class="ml-auto flex items-center gap-2">
        <button class="btn btn-dark" data-testid="open-package" @click="packInput?.click()"><Icon name="upload" :size="15" />放入整包</button>
        <n-dropdown :options="menu" trigger="click" @select="onMenu">
          <button class="btn btn-dark" data-testid="template-menu"><Icon name="layers" :size="15" />模板檔</button>
        </n-dropdown>
        <button class="btn btn-dark" data-testid="restart" @click="restart"><Icon name="refresh" :size="15" />重新開始</button>
        <button class="btn btn-gold" :disabled="!canExport" data-testid="open-export" @click="emit('export')"><Icon name="download" :size="15" />匯出全部</button>
      </div>
      <input ref="packInput" type="file" accept=".zip,application/zip" class="hidden" data-testid="package-input" @change="onPack" />
      <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" data-testid="template-input" @change="onTemplateFile" />
    </div>
    <div v-if="state.focus" class="flex h-14 items-center gap-3 border-b border-line bg-panel px-4" data-testid="focus-bar">
      <button class="btn btn-primary !h-10 !px-5 !text-[14px]" data-testid="back-wall" @click="showWall"><Icon name="up" :size="16" style="transform: rotate(-90deg)" />回全部</button>
      <span class="mx-1 h-5 w-px bg-line" />
      <button class="btn btn-icon" title="上一位" @click="step(-1)"><Icon name="up" :size="14" style="transform: rotate(-90deg)" /></button>
      <span class="max-w-40 truncate text-[15px] font-bold" data-testid="focus-name">{{ currentPerson?.name || currentPerson?.id }}</span>
      <button class="btn btn-icon" title="下一位" @click="step(1)"><Icon name="down" :size="14" style="transform: rotate(-90deg)" /></button>
      <span class="text-[12px] text-muted tabular-nums">{{ idx + 1 }} / {{ people.length }}</span>
      <span class="ml-2 text-[13px] text-muted">拖動照片可以移動，拉四角改大小，只影響這一張</span>
      <div class="ml-auto flex items-center gap-2">
        <button v-if="hasPhotoLayer && currentPerson" class="btn" data-testid="focus-photo" @click="photoInput?.click()"><Icon name="upload" :size="15" />{{ photoMatch.byPerson[currentPerson.id] ? '換照片' : '選照片' }}</button>
        <button class="btn" :disabled="!currentPerson || !hasOverride(currentPerson.id)" data-testid="focus-reset" @click="currentPerson && resetOverrides(currentPerson.id)"><Icon name="refresh" :size="15" />還原</button>
        <button class="btn" data-testid="focus-template" @click="editTemplate">改版型</button>
      </div>
      <input ref="photoInput" type="file" accept="image/png,image/webp,image/jpeg" class="hidden" data-testid="focus-photo-input" @change="onPhoto" />
    </div>
    <div v-else-if="!home && !picking" class="flex h-12 items-center gap-3 border-b border-line bg-panel px-4">
      <div class="flex overflow-hidden rounded-md border border-line bg-white" role="group" aria-label="看全部或單張">
        <button class="h-7 px-3 text-[13px] transition disabled:opacity-45" :class="state.view === 'wall' ? 'bg-accent font-bold text-white' : 'hover:bg-accent-soft'" :aria-pressed="state.view === 'wall'" :disabled="!canWall" data-testid="view-wall" @click="showWall">全部</button>
        <button class="h-7 border-l border-line px-3 text-[13px] transition" :class="state.view === 'edit' ? 'bg-accent font-bold text-white' : 'hover:bg-accent-soft'" :aria-pressed="state.view === 'edit'" data-testid="view-edit" @click="state.view = 'edit'">單張</button>
      </div>
      <template v-if="state.view === 'edit'">
      <button class="btn btn-sm btn-icon" :disabled="!people.length" title="上一位" @click="step(-1)"><Icon name="up" :size="14" style="transform: rotate(-90deg)" /></button>
      <n-select class="!w-56" size="small" filterable :options="options" :value="currentPerson?.id" placeholder="尚未匯入名單" :disabled="!people.length" data-testid="person-select" @update:value="gotoPerson" />
      <button class="btn btn-sm btn-icon" :disabled="!people.length" title="下一位" @click="step(1)"><Icon name="down" :size="14" style="transform: rotate(-90deg)" /></button>
      <span class="text-[12px] text-muted tabular-nums" v-if="people.length">{{ idx + 1 }} / {{ people.length }}</span>
      <span class="mx-1 h-5 w-px bg-line" />
      <span class="text-[12px] text-muted">快速找人</span>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-medals" @click="mostMedals">獎牌最多</button>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-name" @click="longestName">名字最長</button>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-nophoto" @click="noPhoto">缺照片</button>
      </template>
      <div v-if="state.view === 'edit'" class="ml-auto flex items-center gap-3">
        <label class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1" :class="state.solo ? 'bg-accent-soft' : ''" :title="'打開後，拖動照片、縮放獎牌區只會改變目前這個人'">
          <n-switch size="small" :value="state.solo" :disabled="!currentPerson" data-testid="solo-switch" @update:value="(v: boolean) => (state.solo = v)" />
          <span class="text-[13px] font-bold">只調這個人</span>
        </label>
        <button class="btn btn-sm" :class="issueCount ? 'btn-danger' : ''" data-testid="issues-btn" @click="state.tab = 'issues'">
          <Icon :name="issueCount ? 'alert' : 'check'" :size="14" />
          {{ issuesState.computing && !issuesState.checked ? '檢查中…' : issueCount ? `${issueCount} 個問題` : '沒有問題' }}
        </button>
      </div>
    </div>
  </header>
</template>
