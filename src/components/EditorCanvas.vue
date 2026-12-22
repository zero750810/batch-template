<script setup lang="ts">
import Konva from 'konva'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { baseFromEffective, boxToOverride, type Anchor, type Box } from '../core/box'
import { ensureFonts, renderPerson } from '../core/render'
import type { Layer, Person } from '../core/types'
import { assets, currentPerson, resetOverrides, setOverride, state } from '../store'
import Icon from './Icon.vue'

const wrap = ref<HTMLDivElement>()
const host = ref<HTMLDivElement>()
const wrapSize = ref({ w: 800, h: 600 })

const fitScale = computed(() => {
  const pad = 56
  return Math.max(0.05, Math.min((wrapSize.value.w - pad) / state.template.width, (wrapSize.value.h - pad - 44) / state.template.height))
})
const scale = computed(() => state.zoom || fitScale.value)
const zoomLabel = computed(() => `${Math.round(scale.value * 100)}%`)

let stage: Konva.Stage
let contentLayer: Konva.Layer
let uiLayer: Konva.Layer
let tr: Konva.Transformer
let ro: ResizeObserver
let buildToken = 0
let raf = 0

const emptyPerson: Person = { id: '', name: '', fields: {}, awards: [] }
const anchorOf = (l: Layer): Anchor | null => (l.type === 'photo' ? 'bottom-center' : l.type === 'medal' ? 'center' : null)

function layoutStage() {
  if (!stage) return
  stage.size({ width: state.template.width * scale.value, height: state.template.height * scale.value })
  stage.scale({ x: scale.value, y: scale.value })
  stage.batchDraw()
}

async function rebuild() {
  if (!stage) return
  const token = ++buildToken
  const person = currentPerson.value ?? emptyPerson
  await ensureFonts(state.template, currentPerson.value ? [currentPerson.value] : [])
  if (token !== buildToken) return
  contentLayer.destroyChildren()
  const { group } = renderPerson(state.template, person, assets, state.overrides[person.id], { interactive: true })
  contentLayer.add(group)
  layoutStage()
  for (const node of group.getChildren() as Konva.Group[]) {
    const layer = state.template.layers.find((l) => l.id === node.id())
    if (!layer) continue
    const type = layer.type
    const editable = !layer.locked && (!state.solo || type === 'photo' || type === 'medal')
    node.listening(editable)
    node.draggable(editable)
    node.on('click tap', (e) => {
      state.selectedLayerId = layer.id
      e.cancelBubble = true
    })
    node.on('dragend', () => commit(node, layer.id))
    node.on('transformend', () => commit(node, layer.id))
  }
  attachTransformer()
  contentLayer.batchDraw()
}

function attachTransformer() {
  const node = contentLayer.findOne(`#${state.selectedLayerId}`) as Konva.Group | undefined
  const layer = state.template.layers.find((l) => l.id === state.selectedLayerId)
  if (!node || !layer || layer.locked || !node.listening()) {
    tr.nodes([])
    uiLayer.batchDraw()
    return
  }
  tr.nodes([node])
  tr.rotateEnabled(!state.solo)
  // 單人微調只能等比縮放，所以只留四個角（邊上的把手會拉成不等比）
  tr.enabledAnchors(state.solo ? ['top-left', 'top-right', 'bottom-left', 'bottom-right'] : ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'])
  // 單人微調只存一個縮放比例，所以一律等比；一般模式的文字與獎牌區可自由拉寬高
  tr.keepRatio(state.solo || (layer.type !== 'text' && layer.type !== 'medal'))
  uiLayer.batchDraw()
}

function commit(node: Konva.Group, layerId: string) {
  const layer = state.template.layers.find((l) => l.id === layerId)
  if (!layer) return
  const next: Box = {
    x: node.x(),
    y: node.y(),
    width: Math.max(4, node.width() * node.scaleX()),
    height: Math.max(4, node.height() * node.scaleY()),
  }
  const rotation = node.rotation()
  node.scale({ x: 1, y: 1 })
  const person = currentPerson.value
  const anchor = anchorOf(layer)
  const ov = person ? state.overrides[person.id]?.[layer.id] : undefined
  if (state.solo && person && anchor) {
    setOverride(person.id, layer.id, boxToOverride(layer, next, anchor))
    return
  }
  const base = ov && anchor ? baseFromEffective(next, ov, anchor) : next
  layer.x = Math.round(base.x * 10) / 10
  layer.y = Math.round(base.y * 10) / 10
  layer.width = Math.round(base.width * 10) / 10
  layer.height = Math.round(base.height * 10) / 10
  layer.rotation = Math.round(rotation * 10) / 10
}

function schedule() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => void rebuild())
}

onMounted(() => {
  stage = new Konva.Stage({ container: host.value!, width: 100, height: 100 })
  contentLayer = new Konva.Layer()
  uiLayer = new Konva.Layer()
  tr = new Konva.Transformer({
    rotationSnaps: [0, 90, 180, 270],
    rotationSnapTolerance: 4,
    anchorSize: 11,
    anchorCornerRadius: 3,
    anchorStroke: '#94560c',
    anchorFill: '#fff',
    borderStroke: '#e9c46a',
    borderStrokeWidth: 2,
    padding: 0,
    boundBoxFunc: (o, n) => (n.width < 12 || n.height < 12 ? o : n),
  })
  uiLayer.add(tr)
  stage.add(contentLayer)
  stage.add(uiLayer)
  stage.on('click tap', (e) => {
    // 只有真的點在畫布空白處才取消選取（Konva 也會把畫布外的放開滑鼠當成點擊）
    if (e.target === stage && host.value?.contains(e.evt.target as Node)) state.selectedLayerId = ''
  })
  ro = new ResizeObserver(() => {
    if (!wrap.value) return
    wrapSize.value = { w: wrap.value.clientWidth, h: wrap.value.clientHeight }
  })
  ro.observe(wrap.value!)
  wrapSize.value = { w: wrap.value!.clientWidth, h: wrap.value!.clientHeight }
  void rebuild()
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('keydown', onKey)
  stage?.destroy()
})

watch(
  () => [state.template, state.overrides, state.solo, state.currentPersonId, state.imageVersion, state.rawRows, state.awardRows, state.photoFiles, state.idColumn, state.nameColumn],
  schedule,
  { deep: true },
)
watch(() => state.selectedLayerId, () => attachTransformer())
watch(scale, layoutStage)

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
  if (t?.isContentEditable) return
  const l = state.template.layers.find((x) => x.id === state.selectedLayerId)
  if (!l || l.locked) return
  const step = e.shiftKey ? 10 : 1
  const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
  const mv = d[e.key]
  if (!mv) return
  e.preventDefault()
  const person = currentPerson.value
  const anchor = anchorOf(l)
  if (state.solo) {
    if (!person || !anchor) return
    const ov = state.overrides[person.id]?.[l.id] ?? { dx: 0, dy: 0, scale: 1 }
    setOverride(person.id, l.id, { ...ov, dx: ov.dx + mv[0], dy: ov.dy + mv[1] })
  } else {
    l.x += mv[0]
    l.y += mv[1]
  }
}

function zoomBy(f: number) {
  state.zoom = Math.min(2, Math.max(0.1, scale.value * f))
}
function onWheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1)
}

const soloName = computed(() => currentPerson.value?.name || currentPerson.value?.id || '')
</script>

<template>
  <div ref="wrap" class="workspace relative flex h-full w-full flex-col overflow-hidden" @wheel="onWheel">
    <div v-if="state.solo && !state.focus" class="z-10 flex min-h-11 shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-gold px-4 py-1.5 text-[13px] text-[#2a1d08]" data-testid="solo-banner">
      <Icon name="user" :size="16" />
      <span class="whitespace-nowrap font-bold">正在單獨調整：{{ soloName }}</span>
      <span class="hidden opacity-80 min-[1500px]:inline">拖動照片、縮放獎牌區，只會改變這個人，不影響其他人</span>
      <button class="btn btn-sm shrink-0" data-testid="solo-reset" @click="currentPerson && resetOverrides(currentPerson.id)">還原這個人</button>
      <button class="btn btn-sm shrink-0" @click="state.solo = false">結束</button>
    </div>
    <div class="relative min-h-0 flex-1 overflow-auto scroll-thin">
      <div class="flex min-h-full min-w-full items-center justify-center p-7">
        <div class="checker shadow-[0_10px_40px_rgba(0,0,0,0.45)]" :style="{ width: state.template.width * scale + 'px', height: state.template.height * scale + 'px' }">
          <div ref="host" data-testid="stage-host" />
        </div>
      </div>
    </div>
    <div class="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-chrome/90 p-1 text-[#efe7d4] backdrop-blur">
      <button class="btn btn-dark btn-sm btn-icon" title="縮小" @click="zoomBy(1 / 1.2)"><Icon name="minus" :size="14" /></button>
      <span class="w-12 text-center text-xs tabular-nums">{{ zoomLabel }}</span>
      <button class="btn btn-dark btn-sm btn-icon" title="放大" @click="zoomBy(1.2)"><Icon name="plus" :size="14" /></button>
      <button class="btn btn-dark btn-sm" title="縮放到剛好放進視窗" @click="state.zoom = 0"><Icon name="fit" :size="14" />符合視窗</button>
    </div>
  </div>
</template>
