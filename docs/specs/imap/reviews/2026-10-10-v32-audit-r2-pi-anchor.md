# IMAP v3.2 R2 direct-anchor 靜態複核（Pi）

## 結論

**新流程確實執行「離開文件 → 帶 hash 的完整 URL 直接入站 → reload」，且保留最終 `open && expanded visible` 斷言；未看到放寬 timeout、重試或忽略 FAIL。** 兩個精確 URL 等待反而增加失敗 gate。

但**不能確認已完整驗證 X01 的「直接入站即展開」與「重新整理後仍展開」兩個狀態**：第一次入站只驗 URL，未驗明細已展開，就立即 reload；只有 reload 後才驗展開。若首次入站不展開、reload 才展開，本 check 仍可能 PASS。這是具體測試覆蓋缺口，不是已證明的產品缺陷，也不能據此宣稱此次修改新增了回歸。

本文僅為靜態複核，不授 Firefox／完整矩陣／產品修復 PASS。Pi 與主責同模型，**不是獨立跨模型簽字**。

## 範圍與證據界線

完整讀取：

- `scripts/imap/e2e/v32-checks.mjs`
- `scripts/imap/e2e/checks.mjs`
- `scripts/imap/e2e/run.mjs`
- `lecture/新手投資講座/industry-map/render/page-v3-client.js`
- `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-n2.md`
- `docs/specs/imap/reviews/evidence/2026-10-10-v32/anchor-full-matrix-failure.json`

僅寫本文；未改 code、執行命令／測試、操作瀏覽器、查外部數據或部署。未核對 live VM metadata。雜湊取自 task_read 回傳，非 Pi 自行重算。

缺少：X01 正式 spec 原文、修改前 `v32-checks.mjs` 原始碼、本輪 Firefox 重跑與完整矩陣 results／receipts／截圖。依派工所述需求評估目前控制流，不冒充完整 spec 比對或逐行 diff。N2 報告是舊輪資料；本輪不重簽 N2／Claude 視覺結論。

## 現行流程逐項判讀

`v32-checks.mjs::details.direct-anchor` 的實際順序：

1. 取得第一個 `a[href^="#detail-"]` 的實際 href，從 `page.url()` 建立 URL 並設定 hash。
2. `page.goto('about:blank')`：先離開目前文件，避免只在同一文件上做 fragment 導航。
3. `page.goto(url.href)`：以帶 hash 的完整 URL 載入文件。
4. `page.waitForURL(url.href, {timeout:3000})`：字串參數為精確目標 URL，沒有 glob／regex／只比 pathname。
5. `page.reload()`，再以相同精確 URL、3000 ms 等待。
6. 依 width 選目標：≤640 用對應 `data-direction-id` 手機卡的直屬 details；其餘用 href 對應桌機列的 details。
7. 等待該 details 內第一個 `.expanded` visible；成功仍要求 `getAttribute('open') !== null` **且** `.expanded` visible。

`run.mjs` 仍設定 default timeout **3000 ms**、navigation timeout **15000 ms**。兩個新增 URL 等待各自明訂 3000 ms；expanded 等待沿用 default 3000 ms。這些是各操作門檻，不是整個 check 的總耗時上限；goto／reload 的 navigation 門檻仍是 15000 ms。

沒有用點 anchor、手動設 `details.open`、dispatch hashchange 或注入 client 腳本來替代入站測試；沒有 retry、擴大原有 default timeout 或把 catch 當 PASS。

## 斷言強度與具體缺口

### A1：首次入站的展開狀態未獨立驗證

**位置：第一次 `waitForURL` 後、`reload()` 前。** 目前只確認 URL 含目標 hash，不確認對應 details 的 open 或 expanded 可見。

因此不能排除以下假陽性：首次完整入站 URL 正確但明細仍關閉；reload 後明細才展開；最終 check PASS。URL 正確不等於內容已展開，reload 後成功也不能反推 reload 前成功。

建議主責在首次 URL 等待後、reload 前，以同一 width／id 的目標 details，另驗 **expanded visible + open**；reload 後保留目前兩個斷言及精確 URL gate。兩階段最好各留結果或階段欄位，首次 FAIL 不能被第二階段 PASS 覆蓋。保持既有 3000 ms default，勿以增加等待／重試替代斷言。

舊 N2 報告也描述「goto、reload 後等待展開」，但修改前 source 不在包內；本輪只確認此缺口存在於現行程式，**不將它定性為此次修改新造成的斷言弱化**。若 X01 要求入站及 reload 各自展開，此項應補齊後再授完整測試覆蓋 PASS。

### A2：新增 URL gate 的失敗診斷較少（非成功門檻弱化）

兩次 `waitForURL`／goto／reload 均在內層 expanded 的 try/catch 之前。若 URL 不符／hash 遺失導致 URL 等待失敗，外層 attempt 會記 `details.direct-anchor: FAIL`，但 evidence 只有 `interaction failed or timed out`，不會走目前含 href、hash、readyState、detailOpen 的詳細分支。

因此**不會靜默忽略失敗**，但可能失去定位「首次入站還是 reload 丟 hash」的重要診斷。建議失敗 evidence 增加 stage、expected URL、actual hash／readyState，仍回 FAIL；本輪不改 code。

### 範圍限制

目前只取第一個 anchor；不是逐一驗所有 `#detail-N`。URL 基底取執行當下 `page.url()`，故驗的是該完整文件 URL 帶 fragment 入站；不能據此額外宣稱入口 `/industry-map/#detail-N` 經 redirect 的 fragment 保留也已專項驗證。是否需這些範圍，須由正式 X01 原文決定，不猜規格。

## Client 與既有失敗證據

現行 `page-v3-client.js` 的 `expandAnchor()`：只接受 `#detail-數字`，對桌機列及手機卡中的 details 設 `open=true`，依可見容器捲動；註冊 hashchange／anchor click handler 後立即呼叫一次 `expandAnchor()`。此控制流與初次載入／reload 讀取 location.hash 的目的相符，但靜態相符不證明瀏覽器實際行為。

client 本輪回傳 SHA256 與舊 N2 報告所列來源 inventory 未在本包直接提供可比對的 client 值；依派工「frontclient 未改」作背景陳述，**不宣稱已獨立做版本 diff**。

保留的 `anchor-full-matrix-failure.json` 明確記錄：

- 狀態 `INTERRUPTED_AFTER_CONFIRMED_FAILURE`，停止時 completedAtStop = 198。
- case `signed-top-firefox-414-normal`；check `details.direct-anchor`。
- href `#detail-1`，實際 hash 空，readyState `complete`，detailCount 1，detailOpen null，expandedVisible false。
- `.expanded` visible 等待逾時 3000 ms。
- `causeNotYetProven: true`。

這份證據支持「該輪已確認 FAIL 並停止保留」，不支持根因是 Firefox、產品或同文件導航競態。completedAtStop 不是完整矩陣驗收數，也不是 198 組全 PASS 的證明。新流程有針對文件導航方式改動，但**根因未證、修復未證**。

Firefox 全九寬度＋reduce 兩輪正在跑、完整全部矩陣 pending，為派工提供的當時進度；本包沒有新執行結果，不能授予已通過。

## 可追溯 SHA256

| 路徑 | task_read SHA256 |
| --- | --- |
| `scripts/imap/e2e/v32-checks.mjs` | `5d4d1f5c6027028278342a83602528c10151fee4e13d81caa447370bc6eaca1e` |
| `scripts/imap/e2e/checks.mjs` | `63e67c73e894e8346101d90f365890e2f911bad6bcb541c4450ef76c4c902357` |
| `scripts/imap/e2e/run.mjs` | `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f` |
| `lecture/新手投資講座/industry-map/render/page-v3-client.js` | `573a6470909d3101807d55284f4f90ff19171ad67fde71ced62bb59a144df4f5` |
| `docs/specs/imap/reviews/2026-10-10-v32-audit-r2-pi-n2.md` | `f28f9abc0248186674ac063b1b81655fdbd10e83dca4e5f64fcfcf263ba2ae34` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/anchor-full-matrix-failure.json` | `3b4f9b2a71c22a9040b1aca1f5dc6de269fb8462a5547c786580facf3c948d26` |

## 建議主責驗收（Pi 未執行）

若已有相同 source 的矩陣正在跑，不重複啟動競爭資源。先保留現輪結果；若補首次入站斷言，該修改會形成新 source，需重新驗候選，不能沿用舊 receipt 作新 source PASS。

```sh
# signed-top Firefox：九寬度；runner 自動加 390 reduce，每輪 10 matrix cases
node scripts/imap/e2e/run.mjs --fixtures signed-top --browsers firefox --widths 320,375,390,414,768,1024,1280,1440,1920 --repeat 2 --out .tmp/imap-v32-r2-anchor-firefox

# 完整 local：預設所有 fixtures、三引擎、九寬度＋390 reduce；保留 probes
node scripts/imap/e2e/run.mjs --repeat 2 --auth-file /PRIVATE/imap-auth.json --out .tmp/imap-v32-r2-anchor-local-auth
```

登入 staging 的完整 fixture 矩陣及 current 檢查仍需主責在既有授權／候選 bytes 核對完成後執行；本輪不授部署批准。可沿用 N2 報告的 staging 命令，但 `${CANDIDATE_SHA256}` 必須是實際已核對候選，auth 路徑也須是真實私有 0600 檔，不把占位當可執行設定。

驗收核對：source inventory 對應最終候選、完整 coverage、每輪 0 FAIL、兩輪 fingerprint 相同；若再 FAIL，保留階段診斷／log／截圖，不降門檻。小範圍成功不替代完整矩陣，完整矩陣成功也不自動證明原失敗根因。
