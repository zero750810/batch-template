<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ISSUE_LABEL, type Issue } from '../core/issues'
import { isImageName } from '../core/packageZip'
import { ensureFonts } from '../core/render'
import { ThumbRenderer } from '../core/thumbs'
import type { Person } from '../core/types'
import { issuesByPerson, issuesState, looseIssues } from '../issuesStore'
import { guideUrl } from '../site'
import { assets, confirmPhoto, openFromWall, people, photoMatch, state, wallFocus } from '../store'
import { usePackageIn } from '../usePackageIn'
import Icon from './Icon.vue'

const { copyForAi, givePhoto } = usePackageIn()
const THUMB = 480 // 畫面上約 200～240，兩倍寬在高解析螢幕才清楚

const hasPhotoLayer = computed(() => state.template.layers.some((l) => l.type === 'photo'))
const needs = computed(() => people.value.filter((p) => issuesByPerson.value.has(p.id)))
const rest = computed(() => people.value.filter((p) => !issuesByPerson.value.has(p.id)))
type Row = { key: string; head: string } | { key: string; p: Person; issues: Issue[] }
// 標題和卡片放同一串：照片補好後卡片只是換位置，不會重做
const rows = computed<Row[]>(() => {
  const card = (p: Person) => ({ key: `p:${p.id}`, p, issues: issuesByPerson.value.get(p.id) ?? [] })
  if (!needs.value.length) return rest.value.map(card)
  return [
    { key: 'h:needs', head: `先看這 ${needs.value.length} 張` }, ...needs.value.map(card),
    ...(rest.value.length ? [{ key: 'h:rest', head: `其他 ${rest.value.length} 張` }, ...rest.value.map(card)] : []),
  ]
})
const reason = (list: Issue[]) => [...new Set(list.map((i) => (i.kind === 'missingMedal' ? i.title : ISSUE_LABEL[i.kind])))].join('、')

function pickAwards() {
  state.view = 'edit'
  state.tab = 'data'
}

function open(p: Person, issues: Issue[]) {
  openFromWall(p.id, issues.find((i) => i.kind === 'textOverflow')?.layerId)
}

// ---------- 換照片 ----------
const picker = ref<HTMLInputElement>()
const over = ref('')
let pickFor = ''
function pick(id: string) { pickFor = id; picker.value?.click() }
function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  void givePhoto(pickFor, f)
}
/** 一張圖拖到某個人身上就是換他的照片；其他情況交給整個畫面的拖放處理 */
function onDrop(e: DragEvent, id: string) {
  over.value = ''
  const fs = e.dataTransfer?.files
  if (!hasPhotoLayer.value || fs?.length !== 1 || !isImageName(fs[0].name)) return
  e.preventDefault()
  void givePhoto(id, fs[0])
}

// ---------- 縮圖：看得到的才畫，一次一張 ----------
const urls = reactive<Record<string, string>>({})
const root = ref<HTMLDivElement>()
const visible = new Set<string>()
const drawn = new Map<string, number>()
let version = 1
let alive = true
let pumping = false
let renderer: ThumbRenderer
let io: IntersectionObserver

async function pump() {
  if (pumping) return
  pumping = true
  try {
    let fontsFor = 0
    while (alive) {
      const now = version
      const p = people.value.find((x) => visible.has(x.id) && drawn.get(x.id) !== now)
      if (!p) break
      if (fontsFor !== now) { await ensureFonts(state.template, people.value); fontsFor = now; if (!alive) break }
      const blob = await renderer.render(state.template, p, assets, state.overrides[p.id], THUMB)
      if (!alive) break
      drawn.set(p.id, now)
      if (blob) {
        const old = urls[p.id]
        urls[p.id] = URL.createObjectURL(blob)
        if (old) setTimeout(() => URL.revokeObjectURL(old), 1000)
      }
      await new Promise((r) => setTimeout(r, 0))
    }
  } finally { pumping = false }
}

function observe() {
  io.disconnect()
  visible.clear()
  root.value?.querySelectorAll('[data-person]').forEach((el) => io.observe(el))
}

let timer: number | undefined
watch(
  () => [state.template, state.overrides, state.imageVersion, state.rawRows, state.awardRows, state.idColumn, state.nameColumn],
  () => { clearTimeout(timer); timer = window.setTimeout(() => { version++; void pump() }, 60) },
  { deep: true },
)
watch(() => rows.value.map((r) => r.key).join('|'), () => void nextTick(observe))

onMounted(async () => {
  renderer = new ThumbRenderer()
  io = new IntersectionObserver((list) => {
    for (const e of list) {
      const id = (e.target as HTMLElement).dataset.person!
      if (e.isIntersecting) visible.add(id); else visible.delete(id)
    }
    void pump()
  }, { root: root.value, rootMargin: '500px 0px' })
  observe()
  if (wallFocus.value) {
    await nextTick()
    root.value?.querySelector(`[data-person="${CSS.escape(wallFocus.value)}"]`)?.scrollIntoView({ block: 'center' })
    wallFocus.value = ''
  }
})
onBeforeUnmount(() => {
  alive = false
  clearTimeout(timer)
  io.disconnect()
  renderer.destroy()
  Object.values(urls).forEach((u) => URL.revokeObjectURL(u))
})

const problemsForAi = computed(() => `我把整包放進網站，網站說有這些問題，請修好再重新打包給我：\n${state.packageProblems.map((x) => `- ${x}`).join('\n')}\n說明書：${guideUrl}`)
</script>

<template>
  <div ref="root" class="scroll-thin h-full overflow-auto bg-paper px-6 py-5" data-testid="wall">
    <div class="mb-4 flex items-baseline gap-3">
      <h1 class="text-[18px] font-bold">共 {{ people.length }} 張</h1>
      <p class="text-[13px] text-muted" data-testid="wall-status">
        <template v-if="!issuesState.checked || issuesState.computing">檢查中…</template>
        <template v-else-if="needs.length">{{ needs.length }} 張要處理。點任何一張可以放大、調照片</template>
        <template v-else>檢查過都沒有問題。點任何一張可以放大、調照片</template>
      </p>
    </div>

    <section v-if="state.packageProblems.length" class="mb-4 rounded-xl border border-[#e5b9ad] bg-[#fff5f2] p-4" data-testid="package-problems">
      <h2 class="flex items-center gap-2 text-[14px] font-bold text-danger"><Icon name="alert" :size="16" />整包有東西要修</h2>
      <ul class="mt-1.5 list-disc pl-6 text-[13px] leading-relaxed"><li v-for="x in state.packageProblems" :key="x">{{ x }}</li></ul>
      <div class="mt-3 flex gap-2">
        <button class="btn btn-primary" @click="copyForAi(problemsForAi)"><Icon name="copy" :size="14" />複製給 AI 修</button>
        <button class="btn" @click="state.packageProblems = []">知道了</button>
      </div>
    </section>

    <section v-if="looseIssues.length" class="mb-4 rounded-xl border border-line bg-panel p-4" data-testid="loose-issues">
      <h2 class="text-[14px] font-bold">有 {{ looseIssues.length }} 項{{ looseIssues.some((i) => i.kind === 'noAwards') ? '要確認' : '對不到人' }}</h2>
      <ul class="scroll-thin mt-1.5 max-h-32 overflow-auto text-[13px] leading-relaxed">
        <li v-for="i in looseIssues" :key="i.key"><b>{{ i.title }}</b>　<span class="text-muted">{{ i.detail }}</span>
          <button v-if="i.kind === 'noAwards'" class="btn btn-sm ml-2" data-testid="go-award-pick" @click="pickAwards">去選獎項欄位</button>
        </li>
      </ul>
    </section>

    <div class="grid gap-x-4 gap-y-5" style="grid-template-columns: repeat(auto-fill, minmax(200px, 1fr))">
      <template v-for="r in rows" :key="r.key">
        <h2 v-if="'head' in r" class="col-span-full text-[14px] font-bold" :class="r.key === 'h:needs' ? 'text-danger' : 'mt-2 text-muted'">{{ r.head }}</h2>
        <article
          v-else
          :data-person="r.p.id" :data-testid="`card-${r.p.id}`"
          class="overflow-hidden rounded-lg border bg-white transition hover:shadow-lg"
          :class="over === r.p.id ? 'border-accent ring-2 ring-accent' : r.issues.length ? 'border-[#dd9a88]' : 'border-line'"
          @dragover="hasPhotoLayer && (over = r.p.id)" @dragleave="over = ''" @drop="onDrop($event, r.p.id)"
        >
          <button class="block w-full cursor-zoom-in bg-[#e9e3d4]" :style="{ aspectRatio: `${state.template.width} / ${state.template.height}` }" :aria-label="`放大 ${r.p.name}`" @click="open(r.p, r.issues)">
            <img v-if="urls[r.p.id]" :src="urls[r.p.id]" alt="" class="h-full w-full" draggable="false" />
          </button>
          <div class="flex min-h-11 items-center gap-2 px-3 py-2">
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-bold" :title="r.p.name">{{ r.p.name || r.p.id }}</div>
              <div v-if="r.issues.length" class="text-[12px] leading-snug text-danger">{{ reason(r.issues) }}</div>
              <button v-if="r.issues.some((i) => i.kind === 'wrongName')" class="btn btn-sm mt-1" :data-testid="`photo-ok-${r.p.id}`" @click="confirmPhoto(r.p.id)"><Icon name="check" :size="13" />照片沒錯</button>
            </div>
            <button v-if="hasPhotoLayer" class="btn btn-sm shrink-0" :class="photoMatch.byPerson[r.p.id] ? '' : 'btn-primary'" :data-testid="`photo-${r.p.id}`" @click="pick(r.p.id)">{{ photoMatch.byPerson[r.p.id] ? '換照片' : '選照片' }}</button>
          </div>
        </article>
      </template>
    </div>
    <input ref="picker" type="file" accept="image/png,image/webp,image/jpeg" class="hidden" data-testid="card-photo-input" @change="onPick" />
  </div>
</template>
