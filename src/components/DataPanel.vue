<script setup lang="ts">
import { computed } from 'vue'
import { NSelect, useMessage } from 'naive-ui'
import { demoMedalZip } from '../core/demo-medals'
import { normalizeMedalName, stemOf } from '../core/medalmatch'
import { addBoundText, addMedalFiles, addPhotoFiles, assetUrl, gotoPerson, importRosterFile, medalMatch, orphanAwards, people, photoMatch, removeAllMedals, removeAllPhotos, removeMedal, removePhoto, rosterSheetName, setAwardPick, setIdColumn, state } from '../store'
import { refused } from '../core/packageZip'
import { defaultAwardPick, headersOf, RosterError } from '../core/roster'
import { usePackageIn } from '../usePackageIn'
import DropZone from './DropZone.vue'
import Icon from './Icon.vue'

const message = useMessage()
const { reportPhotos } = usePackageIn()
const colOptions = computed(() => state.headers.map((h) => ({ label: h, value: h })))
const personOf = (file: string) => people.value.filter((p) => photoMatch.value.byPerson[p.id] === file)
const matchedCount = computed(() => Object.keys(photoMatch.value.byPerson).length)
const awardCount = computed(() => people.value.reduce((n, p) => n + p.awards.length, 0))
const photoMetaOf = (name: string) => state.photoFiles.find((f) => f.name === name)

// 讀不到獎項時當場選；選過之後留著，方便改
const hasMedalArea = computed(() => state.template.layers.some((l) => l.type === 'medal') || state.template.medals.length > 0)
const askAwards = computed(() => state.sheets.length > 0 && (!!state.awardPick || !!state.unreadAwardSheet || (!awardCount.value && hasMedalArea.value)))
const awardSheet = computed(() => state.awardPick?.sheet ?? (state.unreadAwardSheet || null))
const sheetOptions = computed(() => state.sheets.map((s) => ({ label: s.name, value: s.name })))
const awardColOptions = computed(() => headersOf(state.sheets.find((s) => s.name === awardSheet.value)).map((h) => ({ label: h, value: h })))
const shownPick = computed(() => state.awardPick ?? (awardSheet.value ? defaultAwardPick(state.sheets, awardSheet.value) : null))

function place(h: string) {
  addBoundText(h)
  message.success(`已把「${h}」放到畫面，可以拖動調整`)
}
async function onRoster(files: File[]) {
  try {
    await importRosterFile(files[0])
    message.success(`已匯入 ${people.value.length} 人`)
  } catch (e) {
    message.error(e instanceof RosterError ? e.message : '這個檔案讀不進來，請確認是 Excel（.xlsx）或 CSV 檔', { duration: 8000, closable: true })
    console.error(e)
  }
}
async function onPhotos(files: File[]) {
  try {
    reportPhotos(await addPhotoFiles(files))
  } catch (e) {
    message.error('有照片讀不進來')
    console.error(e)
  }
}
const medalUsers = (file: string) => {
  const key = normalizeMedalName(stemOf(file))
  return people.value.filter((p) => p.awards.some((x) => normalizeMedalName(x.name) === key)).length
}
const unusedSet = computed(() => new Set(medalMatch.value.unused))
async function onMedals(files: File[]) {
  try {
    const { count, bad } = await addMedalFiles(files)
    if (bad.length) message.error(`${refused(bad)}（壞掉打不開的也不收）`, { duration: 8000, closable: true })
    if (count) message.success(`已放入 ${count} 張獎牌圖`)
    else if (!bad.length) message.warning('沒有找到圖片檔，獎牌圖請用 PNG、WebP 或 JPG')
  } catch (e) {
    message.error('有獎牌圖讀不進來')
    console.error(e)
  }
}
async function downloadDemoMedals() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(await demoMedalZip())
  a.download = '示範獎牌圖.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
</script>

<template>
  <div class="scroll-thin h-full overflow-auto p-3">
    <div class="section-title !mt-1">名單（Excel 或 CSV）</div>
    <DropZone accept=".xlsx,.xls,.csv,.txt" testid="roster-input" @files="onRoster">
      <div class="flex flex-col items-center gap-1 py-1">
        <Icon name="table" :size="22" />
        <div class="text-[13px] font-bold text-ink">{{ state.rosterName ? '換一份名單' : '把名單拖到這裡，或點一下選檔' }}</div>
      </div>
    </DropZone>
    <details class="mt-2 rounded-lg border border-line bg-white px-3 py-2 text-[12px] leading-relaxed text-muted" data-testid="roster-help">
      <summary class="cursor-pointer font-bold text-ink">名單怎麼寫？一個人有好幾個獎呢？</summary>
      <p class="mt-1.5">第一張工作表，一個人一列：</p>
      <table class="mini-table"><tbody><tr><th>編號</th><th>姓名</th><th>職稱</th></tr><tr><td>001</td><td>王小明</td><td>經理</td></tr><tr><td>002</td><td>陳美麗</td><td>主任</td></tr></tbody></table>
      <p class="mt-2">第二張工作表取名「獎項」，<b class="text-ink">有幾個獎就寫幾列</b>，編號重複寫：</p>
      <table class="mini-table"><tbody><tr><th>編號</th><th>獎項</th></tr><tr><td>001</td><td>年度金獎</td></tr><tr><td>001</td><td>最佳新人獎</td></tr><tr><td>002</td><td>年度金獎</td></tr></tbody></table>
      <p class="mt-1.5">王小明就會有兩顆獎牌，由上到下的順序就是排列順序。</p>
    </details>
    <a class="mt-1.5 inline-block text-[12px] text-accent underline" href="./示範名單.xlsx" download>下載範例 Excel</a>

    <div v-if="people.length" class="mt-3 rounded-lg border border-line bg-white p-3 text-[13px]" data-testid="roster-summary">
      <div class="font-bold">{{ state.rosterName }}</div>
      <div class="mt-0.5 text-muted">共 {{ people.length }} 人，獎項 {{ awardCount }} 筆</div>
      <div class="mt-2 grid grid-cols-2 gap-2">
        <div><span class="field-label">哪一欄是編號</span><n-select size="small" :options="colOptions" :value="state.idColumn" clearable placeholder="沒有（用列號）" @update:value="setIdColumn" /></div>
        <div><span class="field-label">哪一欄是姓名</span><n-select size="small" :options="colOptions" :value="state.nameColumn" @update:value="(v: string | null) => (state.nameColumn = v)" /></div>
      </div>
      <div v-if="askAwards" class="mt-3 rounded-md p-2" :class="awardCount ? 'bg-[#f7f3e8]' : 'bg-[#fbe4dc]'" data-testid="award-pick">
        <div class="text-[12px] font-bold">{{ awardCount ? '獎項從哪裡讀' : '沒有讀到獎項，請指一下在哪裡' }}</div>
        <div class="mt-1.5"><span class="field-label">獎項在哪一張工作表</span><n-select size="small" :options="sheetOptions" :value="awardSheet" placeholder="選工作表" data-testid="award-sheet" @update:value="(v: string) => setAwardPick({ sheet: v })" /></div>
        <div v-if="awardSheet" class="mt-2 grid grid-cols-2 gap-2">
          <div v-if="awardSheet !== rosterSheetName"><span class="field-label">哪一欄是編號</span><n-select size="small" :options="awardColOptions" :value="shownPick?.idColumn ?? null" placeholder="選一欄" data-testid="award-id" @update:value="(v: string) => setAwardPick({ idColumn: v })" /></div>
          <div><span class="field-label">哪一欄是獎項</span><n-select size="small" :options="awardColOptions" :value="state.awardPick?.column ?? null" placeholder="選一欄" data-testid="award-column" @update:value="(v: string) => setAwardPick({ column: v })" /></div>
        </div>
      </div>
      <p v-else-if="!state.sheets.length && !awardCount && hasMedalArea" class="mt-2 text-[12px] text-muted">要指定獎項欄位，請把名單再放一次。</p>
      <div class="mt-3 text-[12px] text-muted">按「放到畫面」就會新增一個顯示這一欄的文字：</div>
      <ul class="mt-1 space-y-1">
        <li v-for="h in state.headers" :key="h" class="flex items-center gap-2 rounded-md bg-[#f7f3e8] px-2 py-1">
          <span class="min-w-0 flex-1 truncate text-[13px]" :title="h">{{ h }}</span>
          <button class="btn btn-sm" :data-testid="`place-${h}`" @click="place(h)"><Icon name="plus" :size="13" />放到畫面</button>
        </li>
      </ul>
      <div v-if="orphanAwards.length" class="mt-2 text-[12px] text-danger">有 {{ orphanAwards.length }} 筆獎項的編號對不到人，請看「問題」頁籤</div>
    </div>

    <div class="section-title">人像照片（要先去背）</div>
    <DropZone accept="image/png,image/webp,image/jpeg" multiple testid="photo-input" @files="onPhotos">
      <div class="flex flex-col items-center gap-1 py-1">
        <Icon name="image" :size="22" />
        <div class="text-[13px] font-bold text-ink">把照片一次全部拖進來</div>
        <div class="text-[12px]">PNG、WebP 或 JPG，可多張</div>
      </div>
    </DropZone>
    <details class="mt-2 rounded-lg border border-line bg-white px-3 py-2 text-[12px] leading-relaxed text-muted">
      <summary class="cursor-pointer font-bold text-ink">照片檔名怎麼取才對得上？</summary>
      <ol class="mt-1 list-decimal pl-4">
        <li>名單裡有「照片檔名」欄，就照那一欄的檔名</li>
        <li>否則檔名開頭是「編號-」或「編號_」，例如 <b>001-王小明.png</b></li>
        <li>否則檔名剛好等於姓名，例如 <b>王小明.png</b></li>
      </ol>
    </details>

    <div v-if="state.photoFiles.length" class="mt-3" data-testid="photo-summary">
      <div class="flex items-center gap-2 text-[13px]">
        <span class="font-bold">已放入 {{ state.photoFiles.length }} 張</span>
        <span class="text-muted">對到 {{ matchedCount }} 人</span>
        <span v-if="photoMatch.missing.length" class="chip chip-warn">缺 {{ photoMatch.missing.length }} 人</span>
        <button class="btn btn-sm btn-danger ml-auto" data-testid="photos-remove-all" @click="removeAllPhotos">全部移除</button>
      </div>
      <ul class="mt-2 space-y-1">
        <li v-for="f in state.photoFiles" :key="f.name" class="flex items-center gap-2 rounded-md bg-white px-2 py-1.5 text-[12px]">
          <span class="min-w-0 flex-1 truncate" :title="f.name">{{ f.name }}</span>
          <button v-if="personOf(f.name)[0]" class="chip chip-ok" @click="gotoPerson(personOf(f.name)[0].id)">{{ personOf(f.name).map((p) => p.name).join('、') }}</button>
          <span v-else class="chip chip-warn">對不到人</span>
          <span v-if="photoMetaOf(f.name)?.opaque" class="chip chip-warn">沒去背</span>
          <button class="btn btn-sm btn-icon border-transparent bg-transparent" title="移除這張" @click="removePhoto(f.name)"><Icon name="close" :size="13" /></button>
        </li>
      </ul>
    </div>

    <div id="medal-library" class="section-title scroll-mt-3">獎牌圖庫（設計師做好的獎牌圖）</div>
    <DropZone accept="image/png,image/webp,image/jpeg" multiple testid="medal-input" @files="onMedals">
      <div class="flex flex-col items-center gap-1 py-1">
        <Icon name="image" :size="22" />
        <div class="text-[13px] font-bold text-ink">把獎牌圖一次全部拖進來</div>
        <div class="text-[12px]">PNG、WebP 或 JPG，可多張</div>
      </div>
    </DropZone>
    <details class="mt-2 rounded-lg border border-line bg-white px-3 py-2 text-[12px] leading-relaxed text-muted">
      <summary class="cursor-pointer font-bold text-ink">獎牌圖檔名怎麼取才對得上？</summary>
      <p class="mt-1">檔名（不含副檔名）要和 Excel「獎項」表裡的獎項名稱<b>一模一樣</b>。例如獎項寫 <b>年度之星達成8次</b>，圖就取名 <b>年度之星達成8次.png</b>。前後的空白、全形或半形空白不影響，其他字（包含大小寫）都要相同。獎項名稱和「達成幾次」都要印在圖上，這裡只負責對應和排版。</p>
      <p class="mt-1.5">同一個獎只要放<b>一張圖</b>，得獎的人會一起用。一個人有好幾個獎，是在 Excel「獎項」表寫好幾列，圖不用另外做。</p>
      <button class="btn btn-sm mt-2" data-testid="demo-medals" @click="downloadDemoMedals"><Icon name="download" :size="13" />下載示範獎牌圖看檔名格式</button>
    </details>

    <div v-if="state.template.medals.length" class="mt-3" data-testid="medal-summary">
      <div class="flex items-center gap-2 text-[13px]">
        <span class="font-bold">已放入 {{ state.template.medals.length }} 張</span>
        <span v-if="medalMatch.missing.length" class="chip chip-warn">缺 {{ medalMatch.missing.length }} 種</span>
        <button class="btn btn-sm btn-danger ml-auto" data-testid="medals-remove-all" @click="removeAllMedals">全部移除</button>
      </div>
      <ul class="mt-2 space-y-1">
        <li v-for="m in state.template.medals" :key="m.file" class="flex items-center gap-2 rounded-md bg-white px-2 py-1.5 text-[12px]">
          <img :src="assetUrl(m.id)" alt="" class="h-6 w-8 shrink-0 object-contain" />
          <span class="min-w-0 flex-1 truncate" :title="m.file">{{ m.file }}</span>
          <span v-if="unusedSet.has(m.file)" class="chip chip-warn">沒有人用到</span>
          <span v-else class="chip chip-ok">{{ medalUsers(m.file) }} 人</span>
          <button class="btn btn-sm btn-icon border-transparent bg-transparent" title="移除這張" @click="removeMedal(m.file)"><Icon name="close" :size="13" /></button>
        </li>
      </ul>
    </div>
  </div>
</template>
