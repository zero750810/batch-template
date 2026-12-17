<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import type { Layer, LayerType } from '../core/types'
import { addImageLayerFromFile, addLayer, duplicateLayer, moveLayer, removeLayer, reorderLayer, state } from '../store'
import Icon from './Icon.vue'

const dialog = useDialog()
const message = useMessage()
const imgInput = ref<HTMLInputElement>()
const dragId = ref('')
const overId = ref('')
const editingId = ref('')

const rows = computed(() => [...state.template.layers].reverse())
const icon = (t: LayerType) => ({ image: 'image', photo: 'user', text: 'type', medal: 'medal' })[t]
const typeLabel = (t: LayerType) => ({ image: '圖片', photo: '照片框', text: '文字', medal: '獎牌組' })[t]

async function onImages(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  for (const f of files) {
    try { await addImageLayerFromFile(f) } catch { message.error(`「${f.name}」讀不進來，請確認是 PNG、WebP 或 JPG`) }
  }
}
function askRemove(l: Layer) {
  dialog.warning({
    title: `刪除「${l.name}」？`,
    content: '刪掉後無法復原。',
    positiveText: '刪除',
    negativeText: '取消',
    onPositiveClick: () => removeLayer(l.id),
  })
}
function onDrop(target: string) {
  if (dragId.value) reorderLayer(dragId.value, target)
  dragId.value = ''
  overId.value = ''
}
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="border-b border-line p-3">
      <div class="mb-2 text-[12px] text-muted">新增圖層</div>
      <div class="grid grid-cols-2 gap-2">
        <button class="btn" data-testid="add-image" @click="imgInput?.click()"><Icon name="image" />圖片</button>
        <button class="btn" data-testid="add-photo" @click="addLayer('photo')"><Icon name="user" />照片框</button>
        <button class="btn" data-testid="add-text" @click="addLayer('text')"><Icon name="type" />文字</button>
        <button class="btn" data-testid="add-medal" @click="addLayer('medal')"><Icon name="medal" />獎牌組</button>
      </div>
      <input ref="imgInput" type="file" multiple accept="image/png,image/webp,image/jpeg" class="hidden" data-testid="image-input" @change="onImages" />
    </div>
    <div class="scroll-thin min-h-0 flex-1 overflow-auto p-2" data-testid="layer-list">
      <p v-if="!rows.length" class="px-3 py-8 text-center text-[13px] leading-relaxed text-muted">
        還沒有圖層。<br />先按上面的「圖片」放進背景、前景彩帶、活動名、Logo，<br />再加一個「照片框」放人像。
      </p>
      <ul class="space-y-1">
        <li
          v-for="l in rows"
          :key="l.id"
          draggable="true"
          class="group rounded-lg border border-transparent transition"
          :class="[state.selectedLayerId === l.id ? 'border-gold bg-accent-soft' : 'hover:bg-[#f3eee1]', overId === l.id && dragId !== l.id ? '!border-accent' : '']"
          :data-testid="`layer-${l.name}`"
          @dragstart="dragId = l.id"
          @dragover.prevent="overId = l.id"
          @dragleave="overId = ''"
          @drop.prevent="onDrop(l.id)"
          @dragend="dragId = ''; overId = ''"
          @click="state.selectedLayerId = l.id"
        >
          <div class="flex h-9 items-center gap-1.5 pl-1 pr-1">
            <span class="cursor-grab text-[#b6ab93]" title="拖曳可調整上下順序"><Icon name="grip" :size="14" /></span>
            <span class="text-muted"><Icon :name="icon(l.type)" :size="15" /></span>
            <input v-if="editingId === l.id" class="min-w-0 flex-1 rounded border border-accent bg-white px-1 text-[13px] outline-none" :value="l.name" data-testid="rename-input" autofocus @click.stop @vue:mounted="({ el }: { el: HTMLInputElement }) => el.select()" @keydown.enter="($event.target as HTMLInputElement).blur()" @keydown.esc="editingId = ''" @blur="(e) => { const v = (e.target as HTMLInputElement).value.trim(); if (editingId === l.id && v) l.name = v; editingId = '' }" />
            <span v-else class="min-w-0 flex-1 truncate text-[13px]" :class="!l.visible ? 'text-muted line-through' : ''" :title="`${l.name}（${typeLabel(l.type)}）雙擊可改名`" @dblclick.stop="editingId = l.id">{{ l.name }}</span>
            <button class="btn btn-sm btn-icon border-transparent bg-transparent" :title="l.visible ? '隱藏' : '顯示'" :data-testid="`vis-${l.name}`" @click.stop="l.visible = !l.visible"><Icon :name="l.visible ? 'eye' : 'eye-off'" :size="15" /></button>
            <button class="btn btn-sm btn-icon border-transparent bg-transparent" :title="l.locked ? '解除鎖定' : '鎖定（畫面上點不到、拖不動）'" :data-testid="`lock-${l.name}`" @click.stop="l.locked = !l.locked"><Icon :name="l.locked ? 'lock' : 'unlock'" :size="15" /></button>
          </div>
          <div v-if="state.selectedLayerId === l.id" class="flex items-center gap-1 px-2 pb-2">
            <button class="btn btn-sm" title="往上一層" data-testid="layer-up" @click.stop="moveLayer(l.id, 1)"><Icon name="up" :size="14" />上移</button>
            <button class="btn btn-sm" title="往下一層" data-testid="layer-down" @click.stop="moveLayer(l.id, -1)"><Icon name="down" :size="14" />下移</button>
            <button class="btn btn-sm btn-icon" title="複製" @click.stop="duplicateLayer(l.id)"><Icon name="copy" :size="14" /></button>
            <button class="btn btn-sm btn-icon btn-danger ml-auto" title="刪除" data-testid="layer-delete" @click.stop="askRemove(l)"><Icon name="trash" :size="14" /></button>
          </div>
        </li>
      </ul>
      <p v-if="rows.length" class="px-2 pt-3 text-[12px] leading-relaxed text-muted">上面的圖層會蓋住下面的。人像照片要放在彩帶「下面」，彩帶才蓋得住人像下緣。整張的底圖和彩帶會先鎖住（鎖頭），這樣在畫面上才點得到它們後面的東西；要調整時先解開鎖頭。</p>
    </div>
  </div>
</template>
