<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ accept: string; multiple?: boolean; testid?: string }>()
const emit = defineEmits<{ files: [files: File[]] }>()
const input = ref<HTMLInputElement>()
const over = ref(false)

function pick(list: FileList | null | undefined) {
  if (!list?.length) return
  emit('files', [...list])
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
    @drop.prevent="over = false; pick($event.dataTransfer?.files)"
  >
    <slot />
    <input ref="input" type="file" class="hidden" :accept="props.accept" :multiple="props.multiple" :data-testid="props.testid" @change="onChange" />
  </div>
</template>
