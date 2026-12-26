<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { loadDemo } from '../core/demo'
import { resetIssues, startIssueWatcher } from '../issuesStore'
import { readDropped } from '../core/packageZip'
import { usePackageIn } from '../usePackageIn'
import { assetInfo, assets, people, refreshEvents, startAutosave, state } from '../store'
import EventHome from './EventHome.vue'
import EditorCanvas from './EditorCanvas.vue'
import ExportDialog from './ExportDialog.vue'
import DataPanel from './DataPanel.vue'
import Icon from './Icon.vue'
import IssuesPanel from './IssuesPanel.vue'
import LayersPanel from './LayersPanel.vue'
import PropsPanel from './PropsPanel.vue'
import TopBar from './TopBar.vue'
import WallView from './WallView.vue'
import Welcome from './Welcome.vue'
import { issueCount } from '../issuesStore'

const showExport = ref(false)
const blank = ref(false)
const { takeFiles } = usePackageIn()
const message = useMessage()
/** 還在「這次是哪一場活動」 */
const picking = computed(() => state.eventId === null)
watch(() => state.eventId, () => { resetIssues(); blank.value = false; showExport.value = false })
// 首頁只留要做的事，編輯用的面板和按鈕先不出現
const home = computed(() => state.ready && !picking.value && !blank.value && !state.template.layers.length && !people.value.length)

// 檔案拖到畫面任何地方都接得住（各個框自己處理掉的除外），也避免瀏覽器直接把檔案打開
const dragging = ref(false)
let dragTimer: number | undefined
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
function onDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  dragging.value = true
  clearTimeout(dragTimer)
  dragTimer = window.setTimeout(() => (dragging.value = false), 200)
}
function onDrop(e: DragEvent) {
  dragging.value = false
  if (e.defaultPrevented || !hasFiles(e)) return
  e.preventDefault()
  if (picking.value) return void message.warning('請先選這次是哪一場活動，再把檔案放進來')
  readDropped(e.dataTransfer!).then(takeFiles, (err) => { console.error(err) })
}
onBeforeUnmount(() => { window.removeEventListener('dragover', onDragOver); window.removeEventListener('drop', onDrop) })

onMounted(async () => {
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('drop', onDrop)
  startAutosave()
  startIssueWatcher()
  try { await refreshEvents() } catch (e) { console.warn('讀不到瀏覽器裡的活動', e); state.notice = '這個瀏覽器讀不到存著的活動，請重新整理再試。' }
  state.ready = true
  // 給自動化測試用的入口（只讀狀態與載入示範），一般使用不會碰到
  ;(window as unknown as Record<string, unknown>).__bt = { state, loadDemo, people, assetInfo, assets }
})

const tabs = [
  { key: 'layers', label: '圖層', icon: 'layers' },
  { key: 'data', label: '名單與照片', icon: 'table' },
  { key: 'issues', label: '問題', icon: 'alert' },
] as const
</script>

<template>
  <div class="flex h-full flex-col">
    <TopBar :home="home" :picking="picking" @export="showExport = true" />
    <p v-if="state.saveFailed && !picking" role="alert" class="shrink-0 border-b border-line bg-[#ffe3d8] px-4 py-2 text-[13px] font-bold text-[#7a2410]" data-testid="save-failed">剛剛的變動沒有存到這台電腦（瀏覽器空間不夠或存不進去），現在關掉分頁會不見。請先用「匯出全部」或「下載模板檔」留一份。</p>
    <div v-if="picking" class="min-h-0 flex-1"><EventHome v-if="state.ready" /></div>
    <div v-else class="flex min-h-0 flex-1">
      <aside v-if="state.view === 'edit'" v-show="!home && !state.focus" :inert="!!state.busy" class="flex w-[300px] shrink-0 flex-col border-r border-line bg-panel">
        <div class="flex border-b border-line">
          <button v-for="t in tabs" :key="t.key" class="relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] transition" :class="state.tab === t.key ? 'font-bold text-ink' : 'text-muted hover:text-ink'" :data-testid="`tab-${t.key}`" @click="state.tab = t.key">
            <Icon :name="t.icon" :size="15" />{{ t.label }}
            <span v-if="t.key === 'issues' && issueCount" class="chip chip-warn !h-4 !px-1.5">{{ issueCount }}</span>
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
        <EditorCanvas v-if="state.view === 'edit'" />
        <WallView v-else />
        <div v-if="dragging && state.view === 'wall'" class="pointer-events-none absolute inset-2 z-20 rounded-xl border-2 border-dashed border-accent" />
        <div v-if="state.busy" class="absolute inset-0 z-30 grid place-items-center bg-[#1c1812]/80 backdrop-blur-[2px]" data-testid="busy" role="status">
          <div class="flex items-center gap-3 rounded-xl bg-panel px-5 py-3 text-[14px] font-bold shadow-2xl">
            <span class="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />{{ state.busy }}
          </div>
        </div>
        <Welcome v-if="home" @blank="blank = true" />
      </main>
      <PropsPanel v-if="state.view === 'edit'" v-show="!home && !state.focus" />
    </div>
    <ExportDialog v-model:show="showExport" />
  </div>
</template>
