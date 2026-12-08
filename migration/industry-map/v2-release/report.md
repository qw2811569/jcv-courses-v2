# IMAP v2 發布候選交付

結論：開發端正式發布接線、離線同日早版→全市場版、瀏覽器與候選 tar gate 均通過；**尚未部署**。真實前一行情日 baseline 補證仍有限制（見下）。不開 PR，未 SSH 正式機、未改正式 nginx/timer，也未送 bundle；沒有新跨模型簽字。原兩份已審分支合併後待派工者 Claude 複審。

## Release 與 packet 對帳

歷史目標行情日 **2026-10-08(Thu)**；工程驗證日 **2026-10-09(Fri)**。全程外部網路行情請求 **0**；只重播已保存 official raw／filings，並逐檔對照歷史 raw SHA。FinMind 實際請求 **0**。

| 產物 | releaseId | scope | 結果 |
| --- | --- | --- | --- |
| native 比較用全市場版 | `20261008-1830-d5024cee` | full | 對正式 `20261008-0000-d5024cee`，20 方向 bytes 欄位一致；唯一差異 `releaseId` |
| 早版 | `20261008-1510-5d76aed3` | critical-early | 20 方向全數重價，前版全市場欄位日期保留 |
| 同日後續全市場版 | `20261008-1830-8a3e4ffe` | full | `earlyConfirmed`；21 關鍵收盤（含同業）與 20 方向全分項／總分／名次一致；status `earlyConfirmed=true` |

native packet SHA256 `6be166798e40a95300cb2120da29e4d7ce2c932f5988349fb78e2e0b0a4db2bb`；全市場 stocks 公開投影 SHA 與 native manifest 完全相同。比較用全市場版將已保存舊規則 baseline 重新計算，只從 native receipt 綁回 baseline releaseId metadata，不改原 inputs／native bytes。後續全市場版用早版作 baseline，所以其 baselineRef／diff metadata 隨流程改變，不拿它冒稱 native packet 相同。詳見 [dry-run-receipt.json](dry-run-receipt.json)。

**限制**：既有歷史早版使用 **2026-10-08(Thu)** 同日全市場 baseline；本機沒有提供 **2026-10-07(Wed)** 完整 native baseline。兩個實際歷史 release 的全市場標示忠於已保存資料，不偽造前一日日期。前一 session 行為以標明 synthetic 的 **2026-10-12(Mon) → 2026-10-13(Tue)** 案例，實走 publish、三種 viewport、日期 guard 與 lazy 個股查詢；三處「全市場資料截至」都指前版，查詢載入成功。真實前一日端到端補證待提供原件／下一真實交易日 O1 驗收。

## 實際發布 bytes 與瀏覽器

CSS／client JS 內嵌 `index.html`；新增 release files 為 `assets/fonts/InterVariable.woff2` **352,240 bytes**、`assets/fonts/OFL.txt` **4,380 bytes**（SIL OFL 1.1）。兩檔在公開與內部 manifest 都有 SHA256／bytes，determinism 逐 bytes 比對包含二進位字型；每個檔案都有 canary 注入拒絕測試，tamper 後 verifyRelease 拒絕。

| 版本 | HTML bytes（≤400,000） | stocks 原始 bytes | stocks gzip bytes（≤600,000） | packet bytes | release metadata bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 早版 | 223872 | 2807537 | 129751 | 88891 | 1318 |
| 同日全市場版 | 223872 | 2807537 | 129751 | 88891 | 17477 |

字型沒有規格 §7 額外上限；HTML 與 stocks gzip 均低於 G-REND-04 預算。首屏 HTML＋字型 576,112 bytes，stocks 保持 lazy。公開路徑集合精確六檔；status.json 仍是站級獨立狀態檔，不凍進 immutable release。

截圖由實際發布檔複製後逐檔 SHA 核對，再以本機 HTTP server 加載當次實際 status bytes：

- 早版：`early/preview-1280.png`、`early/preview-390.png`、`early/preview-375.png`。
- 全市場版：`full/preview-1280.png`、`full/preview-390.png`、`full/preview-375.png`。
- 各目錄另留 hero／圖表／手機明細截圖、`browser-receipt.json`、`actual-release-receipt.json`。

兩版三寬度都 status「正常：狀態已讀回」、字型同站載入、JS errors 0、外站資源 0、頁面／圖表無水平溢位、桌機隱藏手機圖說、手機保留、個股 lazy query／篩選可用。另驗 status 缺失／版本錯誤／停更／延遲等故障狀態。scope 的歷史模擬不冒稱官方實際上架時間量測。

## 候選 program bundle（不送出）

- runtime source commit：`e7ecd70d34f2807380955f57593d97eca58316ef`。
- tar：`.tmp/v2-release-bundle/code.tar`，**18,534,400 bytes**；SHA256 `e43083cdcbad56532574431b00403639928b7e4b00954d10f3713dcb1046944a`。
- manifest：`.tmp/v2-release-bundle/payload/bundle-manifest.json`；SHA256 `051e48aeeeb5db655b0a75d20c735ffbd6a857282e6d7df647a054f60b79921a`；**1335** 檔案。
- template manifest 固定 SHA `0fb5ca5c7449c112eff020389cf3c63973b6a431e075e88c238c8cc5bcca17e1`，所有模板 bytes 逐檔先驗；既有 npm dependencies 保留原核准內容，無安裝。
- timer SHA `ceec572ab407036bf6353b01539dab03f9b0f5e985e1e239a650641f711b5a87`，八個觸發時間；只有候選檔，未安裝。
- actual tar 透過 imap-admin `receive`／`verify_manifest` 在 temp root 驗 scope／members／sizes／SHA／完整閉包；內容掃描排除 repo archive、raw、private、test、private key 材料，npm 原核准 dependency 自帶 tests 保留；**103** 個 relative imports 完整，頁面資源／charts bytes／timer 與候選一致，c selector 支援。沒有呼叫 deploy action。

收據：[bundle-receipt.json](bundle-receipt.json)、[bundle-gate-receipt.json](bundle-gate-receipt.json)、[bundle-manifest.json](bundle-manifest.json)。第一次打包的開發 sandbox 因不完整引用而拒絕，已排除；被拒 tar 只保留在 `.tmp/v2-release-bundle-rejected-sandbox/`，不是候選，不批准／送出。

O1 窗口：備份並停 publisher timer／核對 live→精確 SHA allowlist→deploy-bundle→安裝八時段 timer／精確新增兩檔 nginx path＋MIME→authenticated assets/status/browser/earlyConfirmed native 驗收→失敗恢復原 nginx/timer/程式/payload。詳見 [p4-release-readiness.md](../../p4-release-readiness.md)。既有五日試跑截止 **2026-10-15(Thu)** 不延長。

## 測試與原件

- 圖表 **45/45 PASS**。
- IMAP **481/481 PASS**（含圖表與兩個新增發布／前一 session browser 整合測試）。
- `npm test` 遊戲 server **64/64 PASS**；frozen **105/105 檔案 PASS**。
- deploy scope **17 案 PASS**，forced command **7 種拒絕 PASS**；另實際候選 tar gate **PASS**。
- charts.mjs／研究 judgment／rubric 相對 `91d1ce8` 無 diff；P1/P3 程式無改動。主工作樹原 dirty files 保留，所有開發在指定 worktree。
- 來源審查 byte-identical：page-v2-r3 `06ecef077a5cc4c7ce8b26e7513ab1048e09b3fef7ae183911bc40897c614177`；early-run `d331fa0f30cada899ee17028f4d840f1ed409d2e19365d215a54a541d8be18cc`。

## Git 與磁碟

`feat/imap-v2-release` 自 `91d1ce8` 開分支並 merge `c902e13`；合併衝突保留 v2 視覺／圖例，帶入早版日期。早版 worktree 乾淨、remote 同 SHA、/proc cwd/fd 無使用，已移除，分支保留。webhooks native 查 **0**；推送紀錄另見 `git-delivery.json`；不開 PR。

`df -h /` 開工：`/dev/root 242G 212G 30G 88% /`；收尾：`/dev/root 242G 211G 31G 88% /`。此為共享磁碟快照，不將差額全歸因 worktree。精簡交接在 `/home/chenkuichen/app/test/.tmp/codex-handoffs/2026-10-imap-v2-release.md`。
