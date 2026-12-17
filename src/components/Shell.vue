<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { loadDemo } from '../core/demo'
import { startIssueWatcher } from '../issuesStore'
import { assetInfo, people, restore, startAutosave, state } from '../store'
import EditorCanvas from './EditorCanvas.vue'
import ExportDialog from './ExportDialog.vue'
import DataPanel from './DataPanel.vue'
import Icon from './Icon.vue'
import IssuesPanel from './IssuesPanel.vue'
import LayersPanel from './LayersPanel.vue'
import PropsPanel from './PropsPanel.vue'
import TopBar from './TopBar.vue'
import Welcome from './Welcome.vue'
import { issuesState } from '../issuesStore'

const showExport = ref(false)
const blank = ref(false)

onMounted(async () => {
  await restore()
  startAutosave()
  startIssueWatcher()
  state.ready = true
  // 給自動化測試用的入口（只讀狀態與載入示範），一般使用不會碰到
  ;(window as unknown as Record<string, unknown>).__bt = { state, loadDemo, people, assetInfo }
})

const tabs = [
  { key: 'layers', label: '圖層', icon: 'layers' },
  { key: 'data', label: '名單與照片', icon: 'table' },
  { key: 'issues', label: '問題', icon: 'alert' },
] as const
</script>

<template>
  <div class="flex h-full flex-col">
    <TopBar @export="showExport = true" />
    <div class="flex min-h-0 flex-1">
      <aside class="flex w-[300px] shrink-0 flex-col border-r border-line bg-panel">
        <div class="flex border-b border-line">
          <button v-for="t in tabs" :key="t.key" class="relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] transition" :class="state.tab === t.key ? 'font-bold text-ink' : 'text-muted hover:text-ink'" :data-testid="`tab-${t.key}`" @click="state.tab = t.key">
            <Icon :name="t.icon" :size="15" />{{ t.label }}
            <span v-if="t.key === 'issues' && issuesState.list.length" class="chip chip-warn !h-4 !px-1.5">{{ issuesState.list.length }}</span>
            <span v-if="state.tab === t.key" class="absolute inset-x-3 bottom-0 h-0.5 rounded bg-accent" />
          </button>
        </div>
        <div class="min-h-0 flex-1">
          <LayersPanel v-show="state.tab === 'layers'" />
          <DataPanel v-show="state.tab === 'data'" />
          <IssuesPanel v-show="state.tab === 'issues'" @export="showExport = true" />
        </div>
      </aside>
      <main class="relative min-w-0 flex-1">
        <EditorCanvas />
        <div v-if="state.busy" class="absolute inset-0 z-30 grid place-items-center bg-[#1c1812]/80 backdrop-blur-[2px]" data-testid="busy" role="status">
          <div class="flex items-center gap-3 rounded-xl bg-panel px-5 py-3 text-[14px] font-bold shadow-2xl">
            <span class="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />{{ state.busy }}
          </div>
        </div>
        <Welcome v-if="state.ready && !blank && !state.template.layers.length && !people.length" @blank="blank = true" />
      </main>
      <PropsPanel />
    </div>
    <ExportDialog v-model:show="showExport" />
  </div>
</template>
