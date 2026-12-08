# IMAP P1 實作交付／Claude 複審入口

日期：2026-10-08(Thu)。狀態：`LOCAL_VERIFIED_PENDING_CLAUDE_REVIEW`。實作者／整合測試：Codex；跨模型審查：Claude 待執行。這份是實作與實跑證據，不是自審放行。

工作樹：`/home/chenkuichen/app/jcv-courses.worktrees/imap-p1`；分支：`feat/imap-p1-reproduce`；基底：`e159c423e91b1a301ecc7c80fbcaac796ee0079e`。推送讀回另見 `../../.tmp/imap-p1-push-receipt.json`（worktree 本機收據）。

| 任務 | 結果／證據 |
| --- | --- |
| T0 整合 | 17 份指定未追蹤文件 byte-identical；`p1-import-receipt.json` 列來源／目的 SHA256。只引入主工作樹 CLAUDE.md 第 27 行 IMAP 例外與 readiness 第 54 行；AGENTS.md 未改。Pi 包 A 兩個 SHA256 分別 `3ecc8ad0302bc1a2a785d551b914a7f7f330c66647d50244a49908ea91ae73fb`、`347ec52603a50e6d688a394972bdc0ca62172a7d52746415b8b4eaa86a55bbb0`。新增 `test:imap`，原 `npm test` 不變。 |
| T1 頁面重現 | 新 `engine/legacy-929/run-sandbox.mjs`。舊 build／Python 在一次性歷史佈局副本實跑；輸出 2,130,262 bytes，SHA256 `7a6950e37cee2118c77f1b1c2a72bbbb017c35f7ecf2b48fad8c6f3c823ee16c`。兩次逐 byte 與出貨檔相同；兩次總耗時 1.696／1.627 秒，舊 build 子程序 0.539／0.565 秒（`p1-test-imap.log`）。 |
| T2 分數重現 B | Node `--import`／`registerHooks` 只轉接 ESM resolution 到 sandbox 薄 wrapper，不改舊磁碟程式。記錄 5 次完整輸入／輸出：第 1 次（builder:78）是頁面；第 2 次（builder:80）是舊課堂差異卡；第 3–5 次是金融 PB 顯示試算（r103 observer-policy:31）。全部記於 `p1-score-calls.json`，第 1 次擷取為 canonical JSON fixtures。凍結引擎重算輸出全部欄位相等；附錄 A 20 行名次／方向／代表股／總分／六分項相等。R119 優先＝6213、3231；條件追蹤＝1303、1560、3017。 |
| T3 重現 A | frozen input＋兩個覆寫按 code 合併，只覆寫「轉」及列出的「漲」，滿分因子移除 gapStatus。附錄 D 20 行名次／代表股／總分／六分項逐格相同；空間與倍數採表格顯示口徑核對，原數值未改。 |
| T4 回歸 | `test:imap` 114/114；`npm test` 64/64＋frozen；`check:frozen` 105 檔；`verify:build` 6 產物：全過。`check:all` exit 1，29 過／20 紅，與本輪無 IMAP 的 `2c542fa` 基準 checkout 49 步結果完全一致，archive 新增紅燈 0。 |

原始命令 log 保留 stdout／stderr 的 whitespace，未為格式檢查改寫；其餘本次檔案的 `git diff --check` 通過。

完整 machine receipt：[`p1-verification-receipt.json`](p1-verification-receipt.json)。各命令 log 的 SHA256 在其中；擷取與頁面初次實跑收據：[`p1-sandbox-receipt.json`](p1-sandbox-receipt.json)。執行入口與 sandbox 映射／呼叫說明見 [`engine/legacy-929/README.md`](../../lecture/新手投資講座/industry-map/engine/legacy-929/README.md)。

`check:all` 與舊文件的 18 紅差異是既有第 1 步重寫 `分享教材/source-manifest.json`，使兩個 Git index gate 紅；本輪無 IMAP 的 baseline 也同樣 20 紅。檢查後還原 source-manifest 原 bytes，兩個 gate 分別重跑 PASS（`p1-tracked-assets.log`、`p1-wiring-mutation.log`）；沒有 stage 或 commit 教材改寫。4,215 個 baseline 項目的保全收據見 `p1-preservation-receipt.json`。archive 1,414 檔、research 91 檔重新驗 manifest 皆 PASS；原 imported fixtures／oracle／Pi bytes 再核對皆不變。

原生 `strace -f -e trace=%file` 共 16,916 筆檔案事件，`.retired` 路徑事件 0；完整證據保留於 `p1-native-file-events.log.gz`，未壓縮 SHA256 見 machine receipt。這證明本輪執行不依賴退役路徑，並非只檢查 source 字串。

規格衝突：無阻斷衝突。附錄 D 的 `−5.08` 是藥華藥原空間 `−5.0757` 的顯示進位；兩檔「—」的原倍數標記為 `missing`。測試進位只在表格比較，計分始終用原值。`§11` 的未來供應商列重排正規化留在 assembler 階段；本次只驗固定歷史輸入、不同執行時刻的 bytes 確定性。

未完：Claude 跨模型複審。未做 v2、即時行情、發布、排程、VM 部署、PR、合併；沒有碰 P1／P3／P5 repo 或正式主機。依本次「不碰 P1」範圍，交接留在 P4 本檔，不寫 P1 的 `.tmp/codex-handoffs`。

下一步：Claude 在這個分支獨立重跑 T0 hash 核對、`test:imap`、回歸與受保護 bytes 檢查，再留下跨模型審查結果；未審前不得把本機全綠當成 P1 最終放行。
