<script setup lang="ts">
import { NConfigProvider, NDialogProvider, NMessageProvider, zhTW, dateZhTW } from 'naive-ui'
import Shell from './components/Shell.vue'

const themeOverrides = {
  common: {
    primaryColor: '#94560c',
    primaryColorHover: '#b06a14',
    primaryColorPressed: '#7a4609',
    primaryColorSuppl: '#94560c',
    borderRadius: '7px',
    fontFamily: "'Noto Sans TC', system-ui, sans-serif",
    fontSize: '13px',
    borderColor: '#e4dece',
  },
}
</script>

<template>
  <n-config-provider :theme-overrides="themeOverrides" :locale="zhTW" :date-locale="dateZhTW" abstract>
    <n-message-provider placement="top">
      <n-dialog-provider>
        <Shell />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>
