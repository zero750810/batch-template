# 批次套版

![批次套版：背景＋人像＋彩帶標誌＋文字獎牌＝完成圖](docs/主圖.png)

用一張設計好的版型，依名單**批次產生每個人的頒獎圖**（也能做證書、榜單）。
**👉 線上試用：https://batch-template.zero0810.workers.dev**（按「載入示範」就能玩）

整個工具在你的瀏覽器裡執行：**不上傳任何檔案、不需要帳號、不需要伺服器**。

![編輯器](docs/screenshots/02-編輯器-9顆獎牌.png)

| 9 顆獎牌自動排成兩列 | 1 顆獎牌放大置中 |
|---|---|
| ![](docs/screenshots/成品-9顆獎牌-002-陳美麗.webp) | ![](docs/screenshots/成品-1顆獎牌-001-王小明.webp) |

## 它能做什麼

活動行政拿到設計師給的分層圖（背景、前景彩帶、活動名、Logo）、一份 Excel 名單、一批已經去背的人像照片，
就能一次產出每個人的圖：人像夾在背景與彩帶之間，姓名、地區、職稱自動換成該人的資料，獎牌圖依數量自動排列。獎牌本身是設計師做好的圖（獎項名稱、「達成 8 次」都印在圖上），工具只負責依名稱對應與排版。

## 三步驟

1. **放模板**：把分層圖放進來當「圖片」圖層，加一個「照片框」放人像、幾個「文字」、一個「獎牌組」。畫面上拖拉、縮放、旋轉，所見即所得。第一次用可以按「載入示範」看一個完整的例子。
2. **放名單、照片與獎牌圖**：拖入 Excel（或 CSV）名單，再把去背好的人像照片、設計師做好的獎牌圖一次全拖進來。
3. **檢查並下載**：用上方選單換人預覽；「問題」頁籤會列出缺照片、沒去背、文字太長等問題，點一項就跳到那個人。沒問題就按「匯出全部」，拿到一個 zip。

某一個人想微調位置或大小：打開「只調這個人」，拖動照片、縮放獎牌區，只會改變這個人，不影響其他人，也可以一鍵還原。

## Excel 格式

第一張表是名單，一人一列。欄位名稱自己取，下面是建議的寫法（可下載 [範例 Excel](public/示範名單.xlsx)）：

| 編號 | 姓名 | 地區 | 事業部 | 職稱 |
|---|---|---|---|---|
| 001 | 王小明 | 台北 | 晨光事業部 | 業務行政經理 |
| 002 | 陳美麗 | 高雄 | 海岸事業部 | 資深行銷副總 |

另外建一張叫「**獎項**」的表，**一個獎一列**，用「編號」對應到人（同一個人有幾個獎就寫幾列）：

| 編號 | 獎項 |
|---|---|
| 002 | 年度之星達成8次 |
| 002 | 卓越銀獎 |

同一個人的獎牌，順序就是這張表裡由上到下的順序。「獎項」就是獎牌的名稱，用來去獎牌圖庫找圖（見下一節）。

- 編號欄（編號 / ID / No）與姓名欄（姓名 / 名字 / Name）會自動偵測，也可以在「名單與照片」頁籤改。
- 文字圖層可以「綁欄位」，下拉選單會列出名單的所有欄名。
- 獎項表只需要這兩欄，沒有「上行、下行」這類欄位；名稱要和獎牌圖的檔名一樣。

## 獎牌圖怎麼對上獎項

獎牌是設計師做好的圖，獎項名稱和「達成 8 次」這類字都已經印在圖上。到「名單與照片」頁籤的「獎牌圖庫」，把全部獎牌圖（PNG、WebP、JPG）一次拖進來即可。

- **檔名（不含副檔名）＝獎項名稱**。獎項寫 `年度之星達成8次`，圖就取名 `年度之星達成8次.png`。
- 前後空白、全形與半形空白視為相同；其他字（包含大小寫）必須完全一樣。
- 同一張圖可以給很多人用，圖庫只放一份。
- 排列：每顆照圖本來的長寬比，同一個人的獎牌**統一高度**，依數量平均分列（9 顆 → 5＋4）、每列置中、整組在獎牌框內上下置中，高度不超過「單顆最大高度」。
- 名單上的獎項找不到圖時，會用內建的金框深底把獎項名稱畫出來備用（可在獎牌組的「進階設定：找不到獎牌圖時用」調樣式），並在「問題」頁籤列出「找不到獎牌圖：XXX」。
- 圖庫有圖但沒有人用到，會在「問題」頁籤另外列為「提醒」（不影響匯出）。
- 圖庫跟著模板檔一起存，同一場活動的模板可以直接重用。
- 想看格式：在獎牌圖庫的說明裡按「下載示範獎牌圖」，會拿到一個 zip（程式畫的示範圖，檔名就是獎項名稱，和 `示範名單.xlsx` 搭配）。

## 照片怎麼對上人

優先順序：

1. 名單有「**照片檔名**」欄，就用那一欄（可省略副檔名）。
2. 否則檔名（不含副檔名）開頭是「編號-」或「編號_」，例如 `001-王小明.png`。
3. 否則檔名剛好等於姓名，例如 `王小明.png`。

對不到的人、對不到人的照片、同一張照片對到多人，都會列在「問題」頁籤。

## 匯出

- 預設 **WebP**（畫質 90%，檔案比 PNG 小很多），也可選 JPG 或 PNG。瀏覽器不支援輸出 WebP 時會自動改用 JPG。
- 每張都是模板的原尺寸；全部打包成一個 zip，檔名「編號-姓名.webp」。
- 有進度條，可以隨時取消。
- 實測：200 張 1440×2160（WebP 90%）約 25 秒（Apple 晶片 Mac 上的無頭 Chromium；一般筆電請預期更久，但遠低於 3 分鐘目標）。重測：`pnpm e2e e2e/perf.spec.ts`。

## 存檔

- **自動存檔**：名單、照片、模板、單人微調都會存在這個瀏覽器裡（IndexedDB），重新整理不會遺失。「重新開始」會清掉全部（會先確認）。
- **模板檔**：「模板檔 → 下載模板檔」存成單一檔案（圖片與上傳的字型都包在裡面），之後或換電腦可以「載入模板檔」。名單與照片不在裡面。

## 隱私

所有處理都在你的瀏覽器裡完成。程式執行時**不對外發任何網路請求**：中文字型（思源黑體、思源宋體）一起打包，不用 Google Fonts，也沒有任何分析碼。自動測試會監聽網路請求證明這一點（`e2e/flow.spec.ts`）。

## 限制（第一版）

- 不做去背、不讀 PSD、不能畫形狀或濾鏡、沒有復原（Undo）。
- 瀏覽器內處理，照片與模板很大時要看電腦記憶體；建議用 Chrome、Edge、Firefox 較新版本。

## 開發

需要 Node 22 以上與 pnpm。

```bash
pnpm install
pnpm dev            # 開發伺服器
pnpm check          # 型別檢查 + 單元測試
pnpm build          # 產生 dist/，是純靜態網站，任何靜態空間都能放
pnpm e2e            # 端到端測試（需先 npx playwright install chromium）
pnpm demo:xlsx      # 重新產生 public/示範名單.xlsx
```

技術：Vue 3、Vite、TypeScript、Naive UI、Tailwind、Konva（畫布）、SheetJS（Excel）、fflate（zip）、idb-keyval（自動存檔）。

架構重點：**只有一份渲染邏輯** `renderPerson(模板, 人, 素材, 單人覆寫)`（`src/core/render.ts`），編輯器預覽、問題檢查、批次匯出都呼叫它。版型計算（獎牌排列、文字縮放、照片擺放、單人覆寫換算）是 `src/core/` 底下的純函式，有單元測試。

示範素材全部用程式畫出來（`src/core/demo.ts`），不含任何真人照片或真實品牌。

## English summary

**批次套版 (Batch Template)** is a browser-only bulk image maker. Put in a layered design (background, foreground ribbon, logos), a spreadsheet of people, their cut-out photos and award badge images, and it renders one image per person — names, titles, photo and a variable number of award badges laid out automatically — then downloads them all as a zip (WebP / JPG / PNG).

- Everything runs locally in your browser; no files are uploaded, no account, no server.
- Spreadsheet: sheet 1 = one person per row; sheet 2 named 「獎項」 = `編號 (ID) | 獎項 (award name)`, one award per row. Badge images are matched by file name = award name.
- Try it: https://batch-template.zero0810.workers.dev
- **The UI is currently in Traditional Chinese only.**

## 授權

[MIT](LICENSE)
