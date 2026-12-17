<script setup lang="ts">
import { computed, ref } from 'vue'
import { NDropdown, NSelect, NSwitch, useDialog, useMessage } from 'naive-ui'
import { issuesState } from '../issuesStore'
import { withBusy, clearEverything, currentPerson, gotoPerson, hasOverride, people, photoMatch, state, templateFromFile, templateToFile } from '../store'
import Icon from './Icon.vue'

const emit = defineEmits<{ export: [] }>()
const message = useMessage()
const dialog = useDialog()
const fileInput = ref<HTMLInputElement>()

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
  const issues = issuesState.list.length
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
    const text = await f.text()
    await withBusy('正在載入模板檔…', () => templateFromFile(text))
    message.success('已載入模板檔')
  } catch (err) {
    message.error((err as Error).message)
  }
}
function restart() {
  dialog.warning({
    title: '清除全部重新開始？',
    content: '模板、名單、照片和單人微調都會被清掉，而且無法復原。建議先按「下載模板檔」留一份備份。',
    positiveText: '清除全部',
    negativeText: '先不要',
    onPositiveClick: async () => { await clearEverything(); message.success('已清除') },
  })
}

const canExport = computed(() => people.value.length > 0 && state.template.layers.length > 0)
</script>

<template>
  <header class="shrink-0">
    <div class="flex h-12 items-center gap-6 bg-chrome px-4 text-[#efe7d4]">
      <div class="flex items-center gap-2.5">
        <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#2c261d" stroke="#e9c46a" stroke-opacity=".5" /><rect x="7" y="6" width="12" height="16" rx="2" fill="none" stroke="#e9c46a" stroke-width="2" /><rect x="13" y="10" width="12" height="16" rx="2" fill="#e9c46a" /></svg>
        <span class="text-[15px] font-bold tracking-wide">批次套版</span>
      </div>
      <nav class="flex items-center gap-1" aria-label="步驟">
        <template v-for="(s, i) in steps" :key="s.n">
          <button class="flex items-center gap-2 rounded-md px-2.5 py-1 text-[13px] transition hover:bg-white/10" :class="state.tab === s.tab ? 'bg-white/10' : ''" :data-testid="`step-${s.n}`" @click="state.tab = s.tab">
            <span class="grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold" :class="s.done ? 'bg-gold text-[#2a1d08]' : 'border border-white/30 text-white/70'">
              <Icon v-if="s.done" name="check" :size="12" />
              <template v-else>{{ s.n }}</template>
            </span>
            <span :class="s.done ? 'text-white' : 'text-white/70'">{{ s.label }}</span>
          </button>
          <span v-if="i < steps.length - 1" class="h-px w-5 bg-white/20" />
        </template>
      </nav>
      <div class="ml-auto flex items-center gap-2">
        <n-dropdown :options="menu" trigger="click" @select="onMenu">
          <button class="btn btn-dark" data-testid="template-menu"><Icon name="layers" :size="15" />模板檔</button>
        </n-dropdown>
        <button class="btn btn-dark" data-testid="restart" @click="restart"><Icon name="refresh" :size="15" />重新開始</button>
        <button class="btn btn-gold" :disabled="!canExport" data-testid="open-export" @click="emit('export')"><Icon name="download" :size="15" />匯出全部</button>
      </div>
      <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" data-testid="template-input" @change="onTemplateFile" />
    </div>
    <div class="flex h-12 items-center gap-3 border-b border-line bg-panel px-4">
      <span class="text-[12px] text-muted">預覽</span>
      <button class="btn btn-sm btn-icon" :disabled="!people.length" title="上一位" @click="step(-1)"><Icon name="up" :size="14" style="transform: rotate(-90deg)" /></button>
      <n-select class="!w-56" size="small" filterable :options="options" :value="currentPerson?.id" placeholder="尚未匯入名單" :disabled="!people.length" data-testid="person-select" @update:value="gotoPerson" />
      <button class="btn btn-sm btn-icon" :disabled="!people.length" title="下一位" @click="step(1)"><Icon name="down" :size="14" style="transform: rotate(-90deg)" /></button>
      <span class="text-[12px] text-muted tabular-nums" v-if="people.length">{{ idx + 1 }} / {{ people.length }}</span>
      <span class="mx-1 h-5 w-px bg-line" />
      <span class="text-[12px] text-muted">快速找人</span>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-medals" @click="mostMedals">獎牌最多</button>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-name" @click="longestName">名字最長</button>
      <button class="btn btn-sm" :disabled="!people.length" data-testid="q-nophoto" @click="noPhoto">缺照片</button>
      <div class="ml-auto flex items-center gap-3">
        <label class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1" :class="state.solo ? 'bg-accent-soft' : ''" :title="'打開後，拖動照片、縮放獎牌區只會改變目前這個人'">
          <n-switch size="small" :value="state.solo" :disabled="!currentPerson" data-testid="solo-switch" @update:value="(v: boolean) => (state.solo = v)" />
          <span class="text-[13px] font-bold">只調這個人</span>
        </label>
        <button class="btn btn-sm" :class="issuesState.list.length ? 'btn-danger' : ''" data-testid="issues-btn" @click="state.tab = 'issues'">
          <Icon :name="issuesState.list.length ? 'alert' : 'check'" :size="14" />
          {{ issuesState.computing && !issuesState.checked ? '檢查中…' : issuesState.list.length ? `${issuesState.list.length} 個問題` : '沒有問題' }}
        </button>
      </div>
    </div>
  </header>
</template>
