<script setup lang="ts">
import { computed } from 'vue'
import { NSelect, useMessage } from 'naive-ui'
import { addBoundText, addPhotoFiles, gotoPerson, importRosterFile, orphanAwards, people, photoMatch, removeAllPhotos, removePhoto, state } from '../store'
import DropZone from './DropZone.vue'
import Icon from './Icon.vue'

const message = useMessage()
const colOptions = computed(() => state.headers.map((h) => ({ label: h, value: h })))
const personOf = (file: string) => people.value.filter((p) => photoMatch.value.byPerson[p.id] === file)
const matchedCount = computed(() => Object.keys(photoMatch.value.byPerson).length)
const awardCount = computed(() => people.value.reduce((n, p) => n + p.awards.length, 0))
const photoMetaOf = (name: string) => state.photoFiles.find((f) => f.name === name)

function place(h: string) {
  addBoundText(h)
  message.success(`已把「${h}」放到畫面，可以拖動調整`)
}
async function onRoster(files: File[]) {
  try {
    await importRosterFile(files[0])
    message.success(`已匯入 ${people.value.length} 人`)
  } catch (e) {
    message.error('這個檔案讀不進來，請確認是 Excel（.xlsx）或 CSV 檔')
    console.error(e)
  }
}
async function onPhotos(files: File[]) {
  try {
    const n = await addPhotoFiles(files)
    if (!n) message.warning('沒有找到圖片檔，照片請用 PNG、WebP 或 JPG')
    else message.success(`已放入 ${n} 張照片`)
  } catch (e) {
    message.error('有照片讀不進來')
    console.error(e)
  }
}
</script>

<template>
  <div class="scroll-thin h-full overflow-auto p-3">
    <div class="section-title !mt-1">名單（Excel 或 CSV）</div>
    <DropZone accept=".xlsx,.xls,.csv,.txt" testid="roster-input" @files="onRoster">
      <div class="flex flex-col items-center gap-1 py-1">
        <Icon name="table" :size="22" />
        <div class="text-[13px] font-bold text-ink">{{ state.rosterName ? '換一份名單' : '把名單拖到這裡，或點一下選檔' }}</div>
        <div class="text-[12px]">第一張表一人一列；另一張叫「獎項」的表一獎一列</div>
      </div>
    </DropZone>
    <a class="mt-1.5 inline-block text-[12px] text-accent underline" href="./示範名單.xlsx" download>下載範例 Excel 看格式</a>

    <div v-if="people.length" class="mt-3 rounded-lg border border-line bg-white p-3 text-[13px]" data-testid="roster-summary">
      <div class="font-bold">{{ state.rosterName }}</div>
      <div class="mt-0.5 text-muted">共 {{ people.length }} 人，獎項 {{ awardCount }} 筆</div>
      <div class="mt-2 grid grid-cols-2 gap-2">
        <div><span class="field-label">哪一欄是編號</span><n-select size="small" :options="colOptions" :value="state.idColumn" clearable placeholder="沒有（用列號）" @update:value="(v: string | null) => (state.idColumn = v)" /></div>
        <div><span class="field-label">哪一欄是姓名</span><n-select size="small" :options="colOptions" :value="state.nameColumn" @update:value="(v: string | null) => (state.nameColumn = v)" /></div>
      </div>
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
        <button class="btn btn-sm btn-danger ml-auto" @click="removeAllPhotos">全部移除</button>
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
  </div>
</template>
