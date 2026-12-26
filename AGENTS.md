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
pnpm check:changed  # 平常用這個：型別＋只跑改到的和用到它的（單元與畫面測試，對照表在 scripts/check-changed.mjs）
pnpm check          # 型別 + 整套單元測試；只在升級整個系統都在用的套件時跑，另有每週週測
pnpm build
pnpm e2e            # Playwright（會自己 build + preview）
```
`e2e/perf.spec.ts` 量 200 張匯出秒數；`e2e/screenshots.spec.ts` 重產 `docs/screenshots/`。

## 合併與上線
`main` 是已合併、還沒上線的；`release` 是目前上線的版本。推動 `release` 就由 `.github/workflows/deploy.yml` 部署。
- 合併到 `main`：網站不變。開 PR 前先在本機跑過 `pnpm check:changed` 和 `pnpm build`（GitHub 上不檢查）。
- 還沒上線的有哪些：`git fetch origin && git log --first-parent origin/release..origin/main`。
- 上線：先對要上線的那一版重新安裝、打包一次，再用白話列出這批改了什麼。維護者明確說「上線」後，只推他同意的那一版：`git push origin <提交編號>:release`（不加強制）。
- 部署失敗：重跑那一次（Re-run），不要重跑更早的紀錄，會把舊版蓋上去。
- 退回，或急著修又不想帶上其他還沒上線的：從 `release` 開分支，還原或修好，維護者同意後推上 `release`，再合併回 `main`。不用強制推送。

領域名詞與驗證方式見 `docs/領域筆記/README.md`。

做畫面或改資料結構前先讀 `docs/做事原則.md`。
