# IMAP v3.2 R2：keyboard／details 工具 delta 靜態複核

## 結論與界線

**NEEDS_CHANGES；PASS0 未結。** 本輪只讀四份批准來源全文、寫本報告，未改 code、未執行命令／測試、未操作外部服務或部署。原 `details.expand` root cause 仍未證明；新增診斷與捲動／settle 不等於已修復原故障。新 keyboard 全覆蓋實測仍 pending。

已確認兩個 keyboard 控制流缺口：起始控制未驗證卻預先列為 visited；遍歷使用即時 selector 索引，並未固定節點身分。另有 details 診斷可能被外層 generic catch 覆蓋的錯誤路徑。這些是工具實作問題，不是已證明的 app 缺陷或已重現的假 PASS。

Pi 與 Codex 同模型，本報告不是獨立跨模型簽字。native／Claude／app source 未改是 brief 提供的範圍聲明；本輪未取得相應來源或簽核證據，不重簽它們。

## 讀取來源與 SHA256

以下 SHA256 來自 `task_read` 的整檔讀取回傳，非本人重新執行 hash 命令：

| 路徑 | SHA256 |
| --- | --- |
| `scripts/imap/e2e/checks.mjs` | `93c2369cb2664f6e716dbee2d504ae824f358492f4dd121e3b33bebb02d448c4` |
| `scripts/imap/e2e/v32-checks.mjs` | `9965a89e759563686f97ac7417ca119fad2140dfb85b518823bbd7bf36739e87` |
| `docs/specs/imap/reviews/evidence/2026-10-10-v32/details-expand-full-matrix-failure.json` | `3b123089d8f4898141f517ea149f5d5714eaa1706b7bd746980b6f79255f7ce9` |
| `scripts/imap/e2e/run.mjs` | `b8b35e4ae4c446ee0c90da77b80ac8f6c1558647a2a7b332776aa727a54c6c5f` |

未取得舊版 code，因此本報告核對的是目前實作與 brief 描述，不宣稱已完成逐行歷史 diff。

## 原故障與小矩陣證據

- failure receipt 明載 `INTERRUPTED_AFTER_CONFIRMED_FAILURE`、`completedAtStop: 312`、case `null-value-webkit-1920-normal`、check `details.expand`，唯一 error 是 `interaction failed or timed out`，且 `causeNotYetProven: true`、`stagingMutations: 0`。`completedAtStop` 沒有單位說明，不能把它當作完整矩陣完成或通過。
- receipt 指向 `.tmp/imap-v32-matrix-entry-reload-final2.log`，SHA256 為 `4ff89a81c8b26428d0c8b0e8e9103870768767a7f08a889c91609fbc20f27d35`；亦指向對應 screenshot。本輪沒有讀取原 log／圖片，不能由 generic error 推斷遮擋、WebKit bug 或任何根因。
- brief 回報小矩陣兩輪 216 checks、0 FAIL，但指紋不同；`keyboard.uniqueLabels` 桌機 69／89、手機 49／42，`count` 同為 173。原兩輪 JSON／receipt 未提供，這些數值是任務提供的歷史觀察，未在本輪獨立驗證。
- `run.mjs` 保留完整 report bytes 的 SHA256 指紋比較；兩輪不同即 `repeatability: FAIL`，即使 checks 為 0 FAIL 仍 exit 1。沒有刪除／忽略 `uniqueLabels`、`count` 或放寬 repeatability 的程式。0 FAIL 不能替代穩定性驗收。

## details delta

`checks.mjs` 的 `details.expand`：

- 仍依 width 選桌機表／手機卡第一個 details。
- open／close 各自在 target `:scope > summary` 上先 `scrollIntoViewIfNeeded()`、`settle(page)`，再原生 `.click()`；沒有 force、dispatchEvent、retry 或增加 click timeout。
- `run.mjs` 的 page default timeout 仍為 3000 ms，因此 click 仍採相同 3 秒 timeout。scroll 與 settle 是額外步驟，不代表整段 interaction 只有 3 秒。
- 成功條件是 `open && visible && closed`；新增 `closed` 同時要求 open attribute 消失及 `.expanded` 不可見，並未弱化原展開要求。
- 內層 catch 留下 open／close stage、原 error message（最多 3000 字元）、detailOpen、summary rect、中心點 hit tag/class、viewport 及 scrollY。這是有效診斷改善，不是根因證據。

**D1：診斷失敗會再次落入 generic catch（確定的控制流缺口）。** 內層 catch 還要 await `d.getAttribute('open')` 與 summary `.evaluate()`。如果目標消失、page 關閉／navigation 或 selector timeout，catch 本身會 throw；外層 `attempt` 再把 evidence 換成 `interaction failed or timed out`，原 stage/error 全丟失。需將原失敗資訊先固定，rect/hit 等採獨立 best-effort 診斷；即使診斷失敗也必須維持 FAIL 並保留原 error，不重試 interaction。中心點 hit 也只是失敗後快照，不證明 click 發生時的遮擋狀態。

## keyboard delta

### 已有且未放寬的要求

`v32-checks.mjs` 在 direct-anchor entry／reload 中真的進入新 document。`checks.mjs` 在它返回後關閉所有 details，逐一捲過 A3／B1／C1／D1／E1／F3／G2 並 settle，再建立 inventory。這補上了 reload 後 lazy-chart 準備步驟；但 IO 與 app 的 render 實作不在批准讀取範圍，不能宣称這已證明所有重建完成。

目前沒有 body focus／移除 tabindex／scrollTop 操作；從 inventory 第一個控制 `.focus()` 後使用真 `page.keyboard.press('Tab')`。只遇 body 或回起點可正常終止；非起點重複會 `unexpectedCycle` 並 FAIL。`missingNative` 必須為空，另保留焦點樣式、垂直 inView、`inventory.count + 2` 上限及至少兩個 seen 要求。到上限而未 body／cycle 仍 FAIL。這些條件沒有被降級為抽樣或 retry。

### K1：起始控制未驗證卻已視為 visited（需修）

確切路徑：`.focus(); settle();` 後直接 `new Set([inventory.first])`，首個控制不經 `document.activeElement`、`:focus-visible`、outline／boxShadow、inView 的判斷。後續回起點也在檢查 visible/inView 前就 break。

因此缺口確定存在：首個控制可被記為 visited，但測試並未驗證 focus 真落在它或它有可見焦點。不能用 Playwright `.focus()` 成功返回代替原有可見焦點契約。這是新起點策略留下的盲點；尚未實測證明目前 app 會觸發假 PASS。

建議：起點必須先核對 activeElement 與固定起始節點身分，並套用相同 visible/inView 檢查後才計入 seen；回起點時也先驗焦點狀態再判定 cycle。不增加 retry、延長 timeout 或降低 seen／missing 門檻。

### K2：inventory 是索引快照，不是固定節點身分（需修）

inventory 的 `key` 是 `evaluateAll(ns)` 陣列位置；每次 Tab 後卻重新執行 `document.querySelectorAll(selector)` 的 `indexOf(activeElement)`。first 的 `.nth(inventory.first)` 同樣再次查詢 DOM。

若巡迴期間有插入、移除或重建，原索引可指向別的控制，甚至把非原起點認作 cycle；`missingNative` 仍比對舊索引，無法代表原節點都 visited。這是確定的身分追蹤缺口；DOM 是否真的在此期間變動，本輪來源不足以證明。

建議：不改 app DOM，以固定 node identity 記錄原 inventory／起點；遇 detach、替換或 eligible inventory 漂移直接 FAIL 並輸出診斷。不要只靠 labels（可能重複），也不要從 expected 清单刪除不穩定控制。須保留 count、expectedNative、uniqueLabels、missingNative 等證據及原 cap。

### K3：全原生控制的範圍仍需確認（非已證實 app 漏測）

selector 是 `a[href],button,input,select,summary,[tabindex="0"]`，未涵蓋沒有顯式 tabindex 的 textarea 等原生控制；`native` 又要求 `HTMLElement`，所以 SVG tabindex 控制不在必須 visited 的清單，而自訂 HTML tabindex=0 控制反而在內。名稱 `native` 並不精確等於所有原生／所有鍵盤控制。

eligibility 只看 rect、display／visibility、`n.disabled`、`tabIndex >= 0`；未完整辨識 inert 或 disabled fieldset 的繼承停用狀態。這些可能造成 inventory 不完整或誤納；是否存在於目前頁面，需要 app／實測 inventory，不能猜。原 inView 僅檢查垂直相交，本輪沒有改掉此既有判準。

建議主責明列頁面原生控制種類與預期 inventory，核對實際 DOM；新增診斷而非用排除控制來抹掉 FAIL。不可將目前 selector 範圍直接簽成全頁所有原生控制覆蓋。

## Runner／停止機制

- `run.mjs` 收錄工具與 app 等完整 `sourceFiles` SHA256，並在每輪結尾重驗 SOURCE_DRIFT；正式結案應保存與結果相配的完整來源清單。本報告只有四份來源，不可替代完整 lineage。
- 一般 check FAIL 只加入 results，不會立即停止矩陣；原 receipt 的停輪不能歸功於 runner 自動 fail-fast。恢復後若再出現確認失敗，需由主責保留 evidence 並停輪，不以額外重跑沖淡失敗。
- 每個 matrix case 的磁碟 gate 是 `/` 可用量小於 `20 * 1024**3` 即 throw／exit 2；但 browser 在這個 gate 前已 launch，且 fault probe 路徑沒有同等逐案 gate。不能把 runner 內 gate 當作低磁碟時允許先啟動 browser 的授權。
- brief 回報磁碟 19.2 < 20、browser 測試暫停。本輪無 shell，不能查 live 可用量或通知 owners；請主責通知 owners／更新 `session-coordination.md`。取得 live 空間 gate 與恢復確認前，只做靜態工作。

## 主責驗收建議（本輪皆未執行）

可先做語法檢查，這不等於互動驗收：

```sh
node --check scripts/imap/e2e/checks.mjs
node --check scripts/imap/e2e/v32-checks.mjs
node --check scripts/imap/e2e/run.mjs
```

**以下 browser 命令目前不可跑。** 先通知 owners、確認實體 repo／host、live `/` 可用空間至少 20 GiB 且有足夠餘裕，並處理 K1／K2／D1；本輪無權改 code。

```sh
# 原失敗組定位；runner 另會加入 390px reduced-motion case。
node scripts/imap/e2e/run.mjs --fixtures null-value --browsers webkit --widths 1920 --repeat 2 --out .tmp/imap-v32-r2-keyboard-details-target

# 桌機／手機小矩陣；含自動加入的 reduced-motion 與 full probes。
node scripts/imap/e2e/run.mjs --fixtures full,null-value --browsers chromium,firefox,webkit --widths 390,1920 --repeat 2 --out .tmp/imap-v32-r2-keyboard-details-small

# 保留預設完整 fixture／browser／width 範圍及兩輪指紋比較。
node scripts/imap/e2e/run.mjs --repeat 2 --out .tmp/imap-v32-r2-keyboard-details-full
```

請保留新的 run JSON、receipt、失敗 screenshot／log 與完整 sourceFiles；既有失敗 evidence 不覆蓋、不刪除。每 case 查起點實際焦點、固定 inventory、missingNative／bad、body／cycle／unexpectedCycle，並逐欄比較兩輪差異；不得刪除不穩定數字或只以 0 FAIL 結案。再次 details 失敗時確認 stage 與原 error 是否完整，沒有原根因證據仍不得標「已修」。

## 未解風險／缺資訊

缺舊版工具來源、原失敗 log／screenshot、歷史小矩陣兩輪 JSON／receipt、lazy IO／app／new-discoveries 等實作、live 磁碟與 owners 通知回執，以及本次修改後的完整實測與獨立 Claude 複審。上述缺項不妨礙本次靜態發現，但阻止 PASS0、根因結案與全覆蓋簽核。
