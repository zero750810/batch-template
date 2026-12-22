import { readFileSync } from 'node:fs'
import { marked } from 'marked'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

/** 字型套件同時附 woff 與 woff2；只打包 woff2，避免成品多一倍體積。 */
function woff2Only(): Plugin {
  return {
    name: 'woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource\/.*\.css$/.test(id.split('?')[0])) return null
      return code.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, '')
    },
  }
}

/**
 * 給 AI 讀的說明書（內容只有一份：docs/給AI的說明書.md）。
 * 很多 AI 讀網址時不會執行網頁程式，所以說明書要直接寫在網頁原始碼裡：
 * /ai（網頁）、/ai.md 與 /llms.txt（純文字），首頁原始碼也附一份，網頁程式啟動後就拿掉。
 */
function aiGuide(): Plugin {
  const md = () => readFileSync(new URL('./docs/給AI的說明書.md', import.meta.url), 'utf8')
  const body = () => marked.parse(md(), { async: false })
  const page = () => `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>批次套版：給 AI 的說明書</title>
<link rel="alternate" type="text/markdown" href="./ai.md" />
<style>body{max-width:46rem;margin:0 auto;padding:2rem 1.25rem;font:16px/1.8 system-ui,'PingFang TC','Microsoft JhengHei',sans-serif;color:#211c15;background:#f5f2ea}pre{overflow:auto;background:#fff;padding:1rem;border-radius:8px;font-size:13px;line-height:1.6}table{border-collapse:collapse}td,th{border:1px solid #d8d0bc;padding:.35rem .7rem;text-align:left}h1,h2{line-height:1.3}blockquote{margin:0;padding-left:1rem;border-left:3px solid #c9a24a}</style>
</head>
<body><main>${body()}</main></body>
</html>
`
  const files = (): Record<string, [string, string]> => ({
    'ai.html': [page(), 'text/html'], 'ai.md': [md(), 'text/markdown'], 'llms.txt': [md(), 'text/plain'],
  })
  return {
    name: 'ai-guide',
    transformIndexHtml: { order: 'post', handler: (html) => html.replace('<!--給AI的說明書-->', () => body()) },
    generateBundle() {
      for (const [fileName, [source]] of Object.entries(files())) this.emitFile({ type: 'asset', fileName, source })
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? '').split('?')[0].slice(1)
        const hit = files()[name === 'ai' ? 'ai.html' : name]
        if (!hit) return next()
        res.setHeader('Content-Type', `${hit[1]}; charset=utf-8`)
        res.end(hit[0])
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [woff2Only(), aiGuide(), vue(), tailwindcss()],
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never)
