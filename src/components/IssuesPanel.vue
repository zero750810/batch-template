<script setup lang="ts">
import { computed } from 'vue'
import { ISSUE_LABEL, NOTICE_KINDS, type Issue } from '../core/issues'
import { issuesState } from '../issuesStore'
import { confirmPhoto, gotoPerson, people, state } from '../store'
import Icon from './Icon.vue'

const emit = defineEmits<{ export: [] }>()
const group = (list: Issue[]) => {
  const m = new Map<string, Issue[]>()
  for (const i of list) m.set(i.kind, [...(m.get(i.kind) ?? []), i])
  return [...m.entries()]
}
const groups = computed(() => group(issuesState.list.filter((i) => !NOTICE_KINDS.includes(i.kind))))
const notices = computed(() => group(issuesState.list.filter((i) => NOTICE_KINDS.includes(i.kind))))

function jump(i: Issue) {
  if (i.kind === 'noAwards') state.tab = 'data'
  if (i.personId) gotoPerson(i.personId)
  if (i.layerId) state.selectedLayerId = i.layerId
}
</script>

<template>
  <div class="scroll-thin h-full overflow-auto p-3" data-testid="issues-panel">
    <div v-if="!people.length" class="px-3 py-8 text-center text-[13px] leading-relaxed text-muted">匯入名單和照片後，這裡會自動檢查有沒有問題。</div>
    <div v-else-if="!issuesState.checked" class="px-3 py-8 text-center text-[13px] text-muted">檢查中…</div>
    <div v-else-if="!groups.length" class="rounded-xl border border-line bg-white px-4 py-8 text-center">
      <div class="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-[#e1f0de] text-ok"><Icon name="check" :size="22" /></div>
      <div class="font-bold">沒有發現問題</div>
      <div class="mt-1 text-[12px] text-muted">每個人的照片、文字和獎牌都放得下了</div>
      <button class="btn btn-primary mt-4" @click="emit('export')"><Icon name="download" :size="15" />匯出全部</button>
    </div>
    <template v-if="groups.length">
      <p class="mb-2 text-[12px] text-muted">點一項就會跳到那個人。有問題也可以匯出，只是那幾張可能不好看。</p>
      <section v-for="[kind, list] in groups" :key="kind" class="mb-4">
        <h3 class="mb-1.5 flex items-center gap-2 text-[13px] font-bold">{{ ISSUE_LABEL[kind as keyof typeof ISSUE_LABEL] }}<span class="chip chip-warn">{{ list.length }}</span></h3>
        <ul class="space-y-1">
          <li v-for="i in list" :key="i.key">
            <button class="w-full rounded-lg border border-line bg-white px-3 py-2 text-left transition hover:border-accent hover:bg-accent-soft" :data-testid="`issue-${kind}`" @click="jump(i)">
              <div class="truncate text-[13px] font-bold">{{ i.title }}</div>
              <div class="mt-0.5 text-[12px] leading-snug text-muted">{{ i.detail }}</div>
            </button>
            <button v-if="i.kind === 'wrongName'" class="btn btn-sm mt-1" data-testid="photo-ok" @click="confirmPhoto(i.personId!)"><Icon name="check" :size="13" />照片沒錯</button>
          </li>
        </ul>
      </section>
    </template>
    <template v-if="issuesState.checked && notices.length">
      <p class="mb-2 mt-2 text-[12px] text-muted" data-testid="notice-head">提醒（不影響匯出，只是順便告訴你）</p>
      <section v-for="[kind, list] in notices" :key="kind" class="mb-4">
        <h3 class="mb-1.5 flex items-center gap-2 text-[13px] font-bold">{{ ISSUE_LABEL[kind as keyof typeof ISSUE_LABEL] }}<span class="chip">{{ list.length }}</span></h3>
        <ul class="space-y-1">
          <li v-for="i in list" :key="i.key" class="rounded-lg border border-dashed border-line bg-white px-3 py-2" :data-testid="`issue-${kind}`">
            <div class="truncate text-[13px] font-bold">{{ i.title }}</div>
            <div class="mt-0.5 text-[12px] leading-snug text-muted">{{ i.detail }}</div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
