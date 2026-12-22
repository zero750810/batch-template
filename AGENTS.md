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

## 上線
PR 合併到 `main` 就由 `.github/workflows/deploy.yml` 自動上線，不用手動部署。開 PR 前先在本機跑完上面的驗證（GitHub 上只部署、不檢查）。要退回就在 GitHub 按 Revert 再合併。

領域名詞與驗證方式見 `docs/領域筆記/README.md`。
