import { computed, reactive, watch } from 'vue'
import { computeIssues, NOTICE_KINDS, type Issue } from './core/issues'
import { assets, orphanAwards, people, photoMatch, photoMeta, state } from './store'

export const issuesState = reactive({ list: [] as Issue[], computing: false, checked: false })

/** 問題數（提醒類不算，提醒不影響匯出） */
export const issueCount = computed(() => issuesState.list.filter((i) => !NOTICE_KINDS.includes(i.kind)).length)

let token = 0
let timer: number | undefined

async function run() {
  const my = ++token
  issuesState.computing = true
  const res = await computeIssues({
    template: state.template,
    people: people.value,
    match: photoMatch.value,
    photoMeta: (id) => photoMeta(id),
    orphanAwards: orphanAwards.value,
    assets,
    medalFiles: state.template.medals.map((m) => m.file),
    overrides: state.overrides,
    yieldNow: async () => {
      await new Promise((r) => setTimeout(r, 0))
      return my === token
    },
  })
  if (my !== token || !res) return
  issuesState.list = res
  issuesState.computing = false
  issuesState.checked = true
}

/** 資料有變就（稍等一下）重新檢查；整個程式只呼叫一次 */
export function startIssueWatcher() {
  watch(
    () => [state.template, state.rawRows, state.awardRows, state.photoFiles, state.overrides, state.imageVersion, state.idColumn, state.nameColumn],
    () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => void run(), 350)
    },
    { deep: true, immediate: true },
  )
}
