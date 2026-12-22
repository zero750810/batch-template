<script setup lang="ts">
import { ref } from 'vue'
import { isZip } from '../core/packageZip'

const props = defineProps<{ accept: string; multiple?: boolean; testid?: string }>()
const emit = defineEmits<{ files: [files: File[]] }>()
const input = ref<HTMLInputElement>()
const over = ref(false)

function pick(list: FileList | null | undefined) {
  if (!list?.length) return
  emit('files', [...list])
}
/** 整包（zip 或資料夾）拖錯框也沒關係：放給整個畫面處理 */
function onDrop(e: DragEvent) {
  over.value = false
  const items = [...(e.dataTransfer?.items ?? [])]
  const files = e.dataTransfer?.files
  if (items.some((i) => i.webkitGetAsEntry?.()?.isDirectory) || [...(files ?? [])].some(isZip)) return
  e.preventDefault()
  pick(files)
}
function onChange(e: Event) {
  pick((e.target as HTMLInputElement).files)
  ;(e.target as HTMLInputElement).value = ''
}
</script>

<template>
  <div
    class="dropzone"
    :class="{ over }"
    role="button"
    tabindex="0"
    @click="input?.click()"
    @keydown.enter.prevent="input?.click()"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop="onDrop"
  >
    <slot />
    <input ref="input" type="file" class="hidden" :accept="props.accept" :multiple="props.multiple" :data-testid="props.testid" @change="onChange" />
  </div>
</template>
