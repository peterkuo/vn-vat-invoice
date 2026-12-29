# vn-vat-invoice 接手紀錄

## 專案定位與地區標記
- **產品名稱**：VN VAT & Household Tax（越南 VAT 8%/10% 與個體戶稅 / Thuế GTGT & Hộ Kinh Doanh VN）
- **Slug / Repo**：`vn-vat-invoice` / `peterkuo/vn-vat-invoice`（**待 GH 發布員統一建倉、推送、啟用 Pages 與投遞 directory-queue**）
- **地區分類**：**(A) 類硬法規／硬格式地區限定 App**，ISO 3166-1 alpha-2 地區代碼：**`VN`**（公開清單 `webApps` 標記 `data-region="VN"`）。
- **語系政策**：Beta 期產品內文 UI 提供 `vi` + `en`（其餘首選語系回退 `en`）；`tools/directory-names.json` 已填齊全 18 語系簡短名稱並附越南地區標示（轉正式版前依 `languages.md` 補齊 18 語系 UI）。
- **目前版本**：`v002 · Beta`（`version.js` 為 `v002`，頁首純文字低調顯示 `v002 · Beta by TaiOne`，計算核心由 `calculator-kit` 驅動）。

## 核心功能與雙導流規範
- **VAT 發票計算（`calc.js` → `calculator-kit`）**：支援 `8%`（臨時減稅，2025/07/01–2026/12/31）、`10%`（標準／排除產業）、`5%`（民生必需），雙向「未稅 → 含稅」與「含稅 → 反推未稅與稅額」。
- **個體戶（Hộ kinh doanh）定額稅率**：依 Thông tư 40/2021/TT-BTC 提供 `1.5%`（1.0% GTGT + 0.5% TNCN）、`4.5%`（3.0% GTGT + 1.5% TNCN）、`7.0%`（5.0% GTGT + 2.0% TNCN），支援「20% GTGT 減免開關」（NĐ 174/2025/NĐ-CP → `1.3%` / `3.9%` / `6.0%`）、雙向「營收 → 稅額與實拿」及「目標實拿 → 反推報價」，並顯示「若為月營收 ×12 是否超過 2026 年 10 億 VND（NĐ 141/2026/NĐ-CP）免稅門檻」提示。
- **雙導流按鈕**：
  - `#moreApps` 固定置於「？」彈窗底部（`#feedback` 旁），指向 `https://peterkuo.github.io/webApps/`，主頁無該連結。
  - `#share` 依 R053 純個人試算工具分流置於「？」彈窗頂端。

## 預覽編號與離線單檔
- 執行 `node tools/icons.mjs` 產生 180/192/512 PNG 圖示、`node tools/prepare-preview.mjs` 確認 `v001` 並建置 `offline.html`。
- `offline.html` 為單檔零 CDN 離線包，僅保留 `#moreApps` 與 `#feedback` 精確白名單外部連結，含完整 MIT License。

## 本機預覽、測試與共用庫品質閘門指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
共用庫品質閘門（於 `C:\projects\webApp` 執行）：
```sh
node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs vn-vat-invoice --strict
node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs vn-vat-invoice
```

## GitHub 儲存庫、Pages 與公開目錄狀態
- **本機 Git**：已初始化 `main` 分支並完成乾淨本機提交（`v001 · Beta`）。
- **待辦（GH 單線解耦）**：**待 GH 發布員統一建倉（`peterkuo/vn-vat-invoice`，Public）、推送 `main`、啟用 GitHub Pages（`main` `/` 根目錄）與投遞 `directory-queue`（標註 `data-region="VN"`、`Beta` 標籤）**。
- **預計 Pages 正式網址**：`https://peterkuo.github.io/vn-vat-invoice/`
- **Local 測試清單**：已透過 `catalog.mjs --add vn-vat-invoice "VN VAT & Household Tax"` 登記。

## 已測項目與結果
- **Wave 3 底線修繕（2026-12-27，維持 `v001 · Beta` 待首發 `pending_gh_publisher`）**：補齊 `#toast:not(:popover-open):not(.show) { display: none }`（R098/R154），並將 `{rate}`／`{vat}` 改為 `.replaceAll()`（R128/R149）；重建 `offline.html`。
- `node tools/icons.mjs`：PASS（產出 180/192/512 PNG）
- `node tools/prepare-preview.mjs`：PASS（`v001`，建置 `offline.html`）
- `node --test tools/verify.mjs`：19/19 PASS（含 `calc.js` 8%/10%/5% 含未稅、Hộ kinh doanh 1.5%/4.5%/7.0% 與 20% 減免、反推與 500M 門檻邊界、`(A)` 類 `vi`+`en` 語系回退、18 語 `directory-names.json`、雙導流白名單與 SW 一致性）
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs vn-vat-invoice --strict`：PASS（0 error, 0 warn）
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs vn-vat-invoice`：PASS（5/5 gates）
- 無頭 Edge 深度手機互動與 `file://offline.html` 巡檢（`390x844`）：PASS（0 console/pageerror、0 水平溢位、0 裁切或遮擋、手機按鈕全數 ≥ 44×44px）

## 免責與法規常數依據
- 主畫面結果區與「？」說明頁均明示「僅供本機試算參考，非正式法律／稅務／財務意見」。
- 法規依據：
  - **Nghị quyết 204/2025/QH15** & **Nghị định 174/2025/NĐ-CP**：2025/07/01–2026/12/31 調降 10% VAT 至 8%（及適用範圍／排除項目、個體戶 GTGT 比率減 20%）。
  - **Thông tư 40/2021/TT-BTC**：Hộ kinh doanh 分業定額稅率 1.5% / 4.5% / 7.0%。
  - **Luật Thuế GTGT 48/2024/QH15** & **Luật 149/2025/QH15**：個體戶年營收免稅門檻由 2025 年 100M VND 調整為 2026/01/01 起 500M VND/年。

## 已知限制與下一步
- 轉正式版（移除 `Beta`）前需補齊全 18 語系 UI（`locales.js`）與 5 角色黑盒假人驗貨（Persona QA）。
- 待 GH 發布員排隊建倉、推送、啟用 Pages 並投遞 `directory-queue`。

## 2026-12-29 · v002 Beta · calculator-kit R&D 3 首款正式同位取代（待確認提交）

- **架構換代（零業務退步）**：計算核心由手寫 `calc.js` 同位升級為 `calculator-kit v1.0.0`（根目錄 `calc-kit.js`＋`calc-descriptor.js`，單庫自足驗證閉包位於 `tools/calculator-kit/`、`tools/oracles/index.json`、`tools/batch-profile.json`、`tools/batch-probes.mjs`），保留全部既有 `LAW_META`、`calculateVat`、`calculateHkd`、`evaluateCalculation` 相容介面與越南 2025–2026 法規參數。
- **四方對拍與狀態無損遷移**：通過 **15,680 組四方對拍**（獨立手算 Oracle × 舊版 v001 封存基準 × Kit ESM × 升級後 `calc.js` 零差異）；`vn-vat-invoice.state.v1` 自動無損升級至 `v2` 並同步維護 `v1` 鏡像以支援無損回退，遇損毀或未來版號 `v2` 絕不覆寫並提供顯式復原橫幅。
- **介面與類試算表能力升級**：新增算式與法定 `HALF_UP` 1 盾取整追溯列、UTF-8 BOM＋防公式注入 CSV 下載、有效快照門控之 A4 單欄列印報表（`@media print` 自動展開算式與免責聲明）、50 步 Undo/Redo（含 `Ctrl/Cmd+Z`）與剪貼簿受限時之可選取 `<textarea>` 複製備援；收斂手機 `390×844` 版面高度，頂列 `44px` 且首屏免捲動即可切換全部 VAT 稅率（消除 v001 之 P2 捲動問題）。
- **驗收結果**：`prepare-preview.mjs` 進版 `v002` 並重建 `offline.html`；`verify.mjs`＋`regression.test.mjs` **22/22 PASS**；R230 `batch-regression.mjs vn-vat-invoice` **5/5 PASS（含 `hkdServiceNetInverse`）**；`check-browser-policy` **PASS**；`stability-lint --strict --print-report` **0 error, 0 warn**；`stability-smoke` **8/8 gates PASS**；Chrome CDP 桌機／手機／A4 列印／`file://offline.html` 實測與截圖通過。

## 2026-12-28 · v001 Beta · VN 首發前修繕（待獨立複驗與 GH 發布員）

- 越南發票以 1 盾步進。含稅 8% 輸入 1、108、100000，按上下鍵復原，108 拆成 100 與 8。NĐ 141/2026 調整個體戶年營收門檻為 10 億越盾，明示報價未套免稅額。個體戶反推整數報價逐筆核對兩稅四捨五入，三行業含減免與否均精確命中目標實收，雙端核對生產／服務業 1,000,000。
- 語言選單移至說明，修正手機安全區、欄寬與桌機配置。年度資料見 calc.js 的 LAW_META，依 UTC+7 判斷複查日期，到期顯示黃條並保留試算。
- verify 與 regression 共 22 項通過，嚴格 lint 0 錯誤 0 警告，smoke 8/8。Edge 桌機 1280×800、手機 390×844 模擬與操作截圖評審 2.1 得 93/100，零 P0／P1。R203 見下。
- R105、R110、R099、R053、R203 通過。雙端輸入金額即換算，含稅 108 拆為 100 與 8，目標實收 1,000,000 逐稅取整後精確命中。P2 手機切換稅率需稍微往下捲動。
- 保留原始 docs/REVIEW.md 作為早期設計紀錄。維持雙語 Beta、公開名稱 18 語，僅本機交付，待同一提交獨立通過後由 GH 發布員處理。
