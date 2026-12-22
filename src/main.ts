import { createApp } from 'vue'
import '@fontsource/noto-sans-tc/400.css'
import '@fontsource/noto-sans-tc/700.css'
import '@fontsource/noto-sans-tc/900.css'
import '@fontsource/noto-serif-tc/400.css'
import '@fontsource/noto-serif-tc/700.css'
import '@fontsource/noto-serif-tc/900.css'
import './style.css'
import App from './App.vue'

document.getElementById('ai-guide')?.remove() // 那段是給不執行網頁程式的 AI 讀的
createApp(App).mount('#app')
