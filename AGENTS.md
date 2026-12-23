# 批次套版

> 給任何 AI：共同規則在維護者的私有 repo `ai-memory` 的 `AGENTS.md`，有權限就先讀。

純瀏覽器（無伺服器）工具：依名單與模板批次產生每人一張圖。介面全繁體中文、白話，不出現 Konva、JSON、layer 等術語（「模板檔」可以）。

## 技術棧
Vue 3 + Vite + TypeScript + Naive UI + Tailwind v4；畫布 Konva（直接用，不用 vue-konva）；SheetJS（從 cdn.sheetjs.com 安裝，不用 npm 舊版）；fflate；idb-keyval；字型 @fontsource（本地打包）。套件管理 pnpm。

## 原則
- **單一渲染函式**：`src/core/render.ts` 的 `renderPerson()` 是唯一產生畫面節點的地方；編輯器、問題檢查（`issues.ts`）、匯出（`export.ts`）都呼叫它，不要寫第二套。
- 版型計算寫成純函式（`medals.ts`、`fit.ts`、`box.ts`、`photos.ts`、`alpha.ts`、`roster.ts`），要有單元測試。
- 執行時不得對外發任何請求（不加 CDN、分析、遠端字型）。
- 不做：去背、PSD、形狀濾鏡、帳號、雲端、PDF、伺服器端。
- 重要的資料結構在 `src/core/types.ts`；所有狀態在 `src/store.ts`（大物件在 runtime Map，不進響應式）。

## 驗證指令
```
pnpm check          # vue-tsc 型別 + vitest 單元測試
pnpm build
pnpm e2e            # Playwright（會自己 build + preview）
```
`e2e/perf.spec.ts` 量 200 張匯出秒數；`e2e/screenshots.spec.ts` 重產 `docs/screenshots/`。

## 合併與上線
- 合併到 `main` 不會上線，網站不變。開 PR 前先在本機跑完上面的驗證（GitHub 上不檢查）。
- 上線要維護者明確說「上線」。先用白話列出這批改了什麼，他同意後才觸發，`commit` 填他同意的那一版：
  `gh api -X POST repos/zero750810/batch-template/actions/workflows/deploy.yml/dispatches -f ref=main -f 'inputs[commit]=<40 碼>'`
- 目前上線的是哪一版：最近一次成功的「上線 …」標題裡的編號。
  `gh api 'repos/zero750810/batch-template/actions/workflows/deploy.yml/runs?branch=main&status=success&per_page=1' -q '.workflow_runs[0].display_title'`
- 合併了還沒上線的：`git log --first-parent <上線中的編號>..origin/main`。
- 退回：經維護者同意，用同一個指令填上一個好的版本。
- 只想試流程會不會壞：`ref` 改填工作分支，只打包、不上線。

領域名詞與驗證方式見 `docs/領域筆記/README.md`。
