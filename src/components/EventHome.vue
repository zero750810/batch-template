<script setup lang="ts">
import { computed, ref } from 'vue'
import { createEvent, deleteEvent, openEvent, state } from '../store'
import { FIRST_EVENT_NAME, type EventEntry } from '../core/storage'

const name = ref('')
const reuse = ref(false)
const hint = ref('')
const asking = ref<string | null>(null)
const working = ref(false)
/** 沿用哪一場的版型；null＝沒挑過，用上一次打開的那場（清單已照打開時間排） */
const picked = ref<string | null>(null)
const source = computed(() => state.events.find((e) => e.id === picked.value) ?? state.events[0])
function pick(e: Event) {
  picked.value = (e.target as HTMLSelectElement).value
  reuse.value = true // 挑了就是要用，不用再去打勾
}

async function run(fn: () => Promise<void>) {
  if (working.value) return
  working.value = true
  try { await fn() } catch (e) {
    console.error(e)
    hint.value = '瀏覽器存不下或讀不到，請再試一次。'
  } finally { working.value = false }
}
function create() {
  if (!name.value.trim()) { hint.value = '請先打活動名稱。'; return }
  void run(async () => {
    if (!(await createEvent(name.value, reuse.value && source.value ? source.value.id : null))) hint.value = '已經有這一場了。要繼續做，請點下面那一場；要開新的，換個名稱。'
  })
}
function enter(e: KeyboardEvent) {
  if (!e.isComposing) create() // 中文選字按的 Enter 不算
}
const open = (e: EventEntry) => void run(() => openEvent(e.id))
const remove = (e: EventEntry) => void run(async () => { await deleteEvent(e.id); asking.value = null })

function when(t: number) {
  const d = new Date(t), now = new Date()
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (d.toDateString() === now.toDateString()) return `今天 ${time}`
  return `${d.getFullYear() === now.getFullYear() ? '' : `${d.getFullYear()} 年 `}${d.getMonth() + 1} 月 ${d.getDate()} 日`
}
</script>

<template>
  <div class="scroll-thin h-full overflow-auto bg-[#241f18] px-6 py-14" data-testid="event-home">
    <div class="mx-auto w-full max-w-[880px]">
      <h1 class="font-['Noto_Serif_TC'] text-[34px] font-black leading-tight text-[#f7efdb]">這次是哪一場活動？</h1>
      <p class="mt-3 text-[14px] text-[#cdc2ab]">每一場的名單、照片和版型都分開放，不會混在一起。</p>
      <p v-if="state.notice" role="alert" class="mt-4 rounded-lg border border-[#ffb59c]/50 px-4 py-3 text-[14px] text-[#ffb59c]" data-testid="event-notice">{{ state.notice }}</p>

      <div class="mt-8 rounded-xl border border-white/15 bg-white/[0.05] p-6">
        <label for="event-name" class="block text-[16px] font-bold text-[#f7efdb]">開新活動</label>
        <div class="mt-3 flex flex-wrap gap-3">
          <input id="event-name" v-model="name" type="text" maxlength="60" placeholder="活動名稱，例如：A 公司 2027 尾牙" class="h-12 min-w-0 flex-[1_1_280px] rounded-lg border border-white/30 bg-black/30 px-3.5 text-[14px] text-[#f7efdb]" data-testid="event-name" @input="hint = ''" @keydown.enter="enter" />
          <button class="btn btn-gold !h-12 !px-7 !text-[15px]" :disabled="working" data-testid="event-create" @click="create">開始</button>
        </div>
        <p v-if="hint" role="alert" class="mt-2.5 text-[13px] text-[#ffb59c]" data-testid="event-hint">{{ hint }}</p>
        <div v-if="source" class="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[#e6d9c2]">
          <label class="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input v-model="reuse" type="checkbox" class="h-5 w-5 accent-[#e8c065]" data-testid="event-reuse" />
            <span>{{ state.events.length > 1 ? '沿用版型' : `沿用「${source.name}」的版型` }}</span>
          </label>
          <select v-if="state.events.length > 1" :value="source.id" aria-label="沿用哪一場的版型" class="h-11 max-w-full min-w-0 cursor-pointer truncate rounded-lg border border-white/30 bg-[#17130e] px-3 text-[13px] text-[#f7efdb]" data-testid="event-reuse-from" @change="pick">
            <option v-for="e in state.events" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
          <span class="text-[#cdc2ab]">只帶版型，名單和照片不會帶過來</span>
        </div>
      </div>

      <template v-if="state.events.length">
        <h2 class="mt-10 mb-3.5 text-[16px] font-bold text-[#f7efdb]">接著做</h2>
        <ul class="flex flex-col gap-3">
          <li v-for="e in state.events" :key="e.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 transition hover:border-gold" data-testid="event-row">
            <template v-if="asking !== e.id">
              <button class="min-w-0 flex-[1_1_320px] cursor-pointer py-1 text-left" :disabled="working" data-testid="event-open" @click="open(e)">
                <span class="block truncate text-[16px] font-bold text-[#f7efdb]">{{ e.name }}</span>
                <span class="block text-[13px] text-[#cdc2ab]">{{ e.count ? `${e.count} 人` : '還沒放名單' }}・上次打開：{{ when(e.openedAt) }}<template v-if="e.id === '' && e.name === FIRST_EVENT_NAME">・原本做到一半的內容</template></span>
              </button>
              <button class="min-h-11 cursor-pointer px-3.5 text-[13px] text-[#cdc2ab] underline hover:text-white" :aria-label="`刪除 ${e.name}`" data-testid="event-delete" @click="asking = e.id">刪除</button>
            </template>
            <template v-else>
              <p class="flex-[1_1_320px] py-1.5 text-[14px] text-[#f7efdb]"><strong>要刪掉「{{ e.name }}」整場嗎？</strong><br /><span class="text-[13px] text-[#cdc2ab]">名單、照片和版型會一起刪掉，救不回來。</span></p>
              <button class="btn btn-dark !h-11" @click="asking = null">先留著</button>
              <button class="min-h-11 cursor-pointer rounded-lg bg-[#ffb59c] px-4 text-[13px] font-bold text-[#3a1409]" :disabled="working" data-testid="event-delete-confirm" @click="remove(e)">刪除整場</button>
            </template>
          </li>
        </ul>
      </template>
      <p class="mt-7 text-[13px] text-[#b9ac96]">活動只存在這台電腦的這個瀏覽器裡，換一台電腦看不到。</p>
    </div>
  </div>
</template>
