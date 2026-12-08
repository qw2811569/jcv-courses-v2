# IMAP v3.2 resume2 — Pi layout delta terminal 靜態複核

- 日期：2026-10-10(Sat)。僅批准包靜態複核；Pi 與主責同模型，不是獨立跨模型簽字。
- **判定：OPEN（N51 失敗路徑 observer 未清理）；N52 STATIC PASS。** 成功路徑未發現此次修改把 count／animation／geometry／error 斷言偷偷放弱。N51 不再強求首子替換符合真 producer，但其新增觀測器缺少例外清理。
- 先讀上份 Pi layout STATIC PASS，再讀本包 checks、真 renderer、capture、near-point、run 與舊 tools log。只新增本報告，未改 source、未 revert，未執行 shell／測試／browser／部署／派工。

## 1. N51：producer 契約正確；失敗清理仍 OPEN

### 成功路徑 — STATIC PASS

`lecture/新手投資講座/industry-map/render/page-v3-charts.js` 的目前 producer：

- B1／C1／D1／E1／G2 經 `obsReveal` 的 `go()` 清空 SVG、重建圖元。
- **F3 是既有容器與 SVG**：`classList.add('revealed')`，將有 animation 的圖元 `style.animation` 設為 `none`，讀 rect，再還原 animation；必要時補 title。並不替換容器首子。
- heat-0 無 SVG 時，F3 仍先執行 class 寫入再合法 return。首子 identity 不是這個產品的 replay 契約。

最新 `checks.mjs` 在真 `centerClick` 前對 actual chart 掛 MutationObserver，觀測 subtree childList 與 style／class attributes；成功讀回時合併 callback 已收 records 與 `takeRecords()`，再 disconnect、delete WeakMap entry。這能接受 F3 合法 class／style 重啟，也接受 reduced-motion 的同值 DOM 寫入，不要求文字／節點 identity 一定改變。

PASS 表達式仍同時要求：

1. `redrawn === true`，即本次觀測窗內有 DOM 寫入。
2. before > 0；僅 F3 heat-0 例外。
3. after count === before count。
4. 動畫 running，或 reduced-motion，或 F3 heat-0 例外。

因此 reduced／heat-0 **沒有免除本次 DOM 寫入要求**，動畫 running 也不能獨自通過。`active` 仍在後續 `settle` finish 動畫前取得。這是把「替換首子」改成符合 producer 的「觀測窗內 DOM 寫入」，不是把相同 count 的完全無寫入舊圖直接視為 replay 成功。Observer 不構成任意非同步因果或 compositor paint 的形式證明，本報告不作此擴張。

### N51-CLEANUP — OPEN：例外會留下活的 observer

**具體控制流：** observer 註冊後，程式直接 await `centerClick(...)`，再 await `active` evaluate；唯一 `disconnect()`／WeakMap `delete()` 位於其後的 `redrawn` evaluate，外面沒有 `finally`。

可具體觸發：replay 控制 disabled／covered 時，`centerClick` 的既有 hit-test 明確 throw。外層 `attempt` 將其記錄為 FAIL 並繼續跑其他 replay／v32／keyboard，但不移除這張 chart 的 observer。`active` evaluate 失敗也有相同清理缺口。這不依賴未知 WPE 根因，也不是已在途命令不可取消的問題。

**影響：** 此觀測窗不再僅止於該 replay；後續 style／class／child writes 仍累積到 records，並保留 mutation targets，直到頁面關閉或同 chart 再次安裝 observer。正常成功路徑有清理，且這個失敗 case 已記 FAIL；**未主張它會把當次失敗改判 PASS**。

**建議修法：** 安裝後以 `try/finally` 管理 observer；保留成功路徑 records＋takeRecords 的讀回，成功／失敗均 disconnect、delete。失敗清理不要把原始輸入錯誤隱藏成 PASS，也不要重送輸入。新增 disabled／covered 或 active-evaluate rejection 的清理 guard，再交回靜態複核。主責需決定清理的既有工具期限政策；本 worker 不擅自加長操作期限。

## 2. N52：自然 lazy DOM readiness — STATIC PASS

最新 checks 在兩處（初始 geometry 前及 keyboard inventory 前）一致執行：

1. DOM `scrollIntoView({block:'center'})` 到 actual chart；A3 是 `#A3`，其餘是 `#ID-chart`。
2. `waitForFunction`，**3000ms、polling 25ms**，等 card 的 `.chart-error`，或 A3 內 SVG，或 F3 `revealed`，或其餘 chart 的 childElementCount > 0。
3. 才 `settle(page)`。

此 readiness 對應 renderer 的自然 IntersectionObserver reveal：SVG 同步重建 children；F3 加 revealed class；失敗寫 `.chart-error`。只捲動與讀 DOM，沒有呼叫 render／replay、dispatch 事件或補寫產品狀態。3 秒是 polling 等待上限，不冒稱 scroll＋settle 合計也只有 3 秒。

error 分支只是讓 setup 結束以進入既有診斷，不代表 error 可以 PASS。geometry 的 content／fallback 與 errors===0、font／overlap／bounds／proportion、packet 值／圖元數量及後續 replay count 斷言仍留在 source。readiness timeout 會向外拋出，由 run 的 case catch 記 `case.completed` FAIL，不吞成成功。

layout task 不保證 IO delivery；此修改明確給自然 DOM 繪製一個有界等待，沒有宣稱修復 WPE rendering 停頓底層根因。

## 3. 延續上份結論與 bytes 界線

- **上份 R1／R2 不重開**：`near-point.mjs` SHA 與上份完全相同，可信輸入＋readout 寫入、完整比對置於 bounded task、失敗 finally cleanup 的 source 保留。
- **capture／Claude N1 不重開**：`capture.mjs` SHA 相同；20 秒同步＋攝影總 budget、paint:true 的 originals RAF 與 font guards 保留。`run.mjs` SHA 亦相同，capture failure 的傳遞與 case error 診斷保留。
- **layout 其餘 bytes 保持**是本工單主責提供的 delta 聲明；本包只有新版 checks 與舊報告的整檔 SHA，沒有舊版 checks bytes，不能獨立逐 byte 驗證只改兩段。新版實讀的 settle／centerClick 與其餘斷言符合上份所述；不把描述比對冒充完整 git diff。
- 上份未在本輪 allowlist 的 new-discoveries／tests／workers／README 不另稱自行驗過 bytes。renderer 本輪真實讀取，但上份沒列其 SHA，不能僅憑本輪 SHA 獨立证明 renderer 跨輪未改；「相同產品 renderer」依主責聲明，與此次 producer 契約分析分開。
- worker 在 manifest 檔案包作業，無法 realpath／git／VM metadata 自驗；缺最新 HEAD 與基準 diff，不借用共享 facts 當自行驗證。

## 4. 證據與待驗收

實讀 `.tmp/imap-v32-resume2-layout-native-tools-final.log`，SHA 與上份相同，記錄 **38 tests／38 pass／0 fail**。它是**較早 helper 驗證**，不是新 checks 的 N51／N52 全功能 PASS，沒有新版 source SHA 綁定，亦非本 worker 執行。

工單說單頁 18 cases、兩輪 signed-top／all-negative／null-value 正在跑。本包沒有新 results／receipt，故不宣稱完成、零 FAIL、repeatability 或 native PASS。完整矩陣與 HTTPS 待驗；本 report 不替代 native、全 app 或 terminal 驗收。

公開界線維持：**已在途協定命令不可取消；layout 非 paint；timer task 不是 frame。** 不把這些界線重列為未知新 bug。不宣稱 Date、raster cap 或本次 layout 調整已修復 WPE 根因。

## 5. 本輪實讀 SHA256

以下均為 `task_read` 回傳的檔案 SHA256，不是 git commit：

| 路徑 | SHA256 |
| --- | --- |
| docs/specs/imap/reviews/2026-10-10-v32-resume2-pi-layout-terminal.md | 39aac5c6765a2016d892802675d17b2c76e0c7c8084911b9f52596d6a1f8441f |
| scripts/imap/e2e/checks.mjs | c115d09fd26964ca263b134d23a2f07bddfe814eb627ab773920f6a52896a2fb |
| lecture/新手投資講座/industry-map/render/page-v3-charts.js | 167dda03a19b46fd4b60120f7d1183ae23e05c71383a466d04bddf1b2d763c4a |
| scripts/imap/e2e/capture.mjs | a91cab76230e81c03f42d9a6a91020f7f01ae4967feac0c20feef658f372de63 |
| scripts/imap/e2e/near-point.mjs | 3e7614b924f3ba92e985c8e8948263b5145b8ae189984458de182138c59b4dc8 |
| scripts/imap/e2e/run.mjs | 50af36d07079fa7f5c5711fd206217775f54e302666268b92d79250e91719ff2 |
| .tmp/imap-v32-resume2-layout-native-tools-final.log | 522ed7c8b4b2d99a635887da7a24d0f88c62606b74a152fd535b56476b87ea0c |

checks 上份 SHA：`8ea6db1e3cdb5d8d1ecab17f78e3fe476d056495bf6ef165543176e515df2061`；capture／near-point／run／tools log 與上份 SHA 完全一致。

## 6. 建議主責驗收（未執行）

1. 先收正在跑的 18 cases × 兩輪完整結果，不另開競爭矩陣；沿用主責已記錄的小矩陣命令。核對新版 checks／renderer sourceFiles、各 replay 的 redrawn／count／animationRestart、reduced／heat-0、null-value 實際 pairs>0 與每項 FAIL。
2. 補 N51-CLEANUP 修法與失敗清理 guard 後，重新綁定 SHA 跑既有 helper suite（舊 38-pass log 不挪作新版證據）：

   ```sh
   node --test scripts/imap/e2e/tool.test.mjs scripts/imap/e2e/workers.test.mjs scripts/imap/e2e/capture.test.mjs scripts/imap/e2e/interaction.test.mjs scripts/imap/e2e/near-point.test.mjs
   ```

3. 依資源 gate 排程完整離線矩陣／audit；以下 CLI 沿用上份交接，本輪未讀 audit 工具：

   ```sh
   node scripts/imap/e2e/run.mjs --out .tmp/imap-v32-matrix --repeat 2
   node scripts/imap/e2e/audit-results.mjs .tmp/imap-v32-matrix .tmp/imap-v32-dimension-audit.json
   ```

4. HTTPS／current、獨立 Claude 視覺複審另循既有授權，不猜未提供的 fixture bundle SHA／auth 路徑／命令。

**未解項：N51 例外 observer cleanup；新版 native receipt、完整矩陣及 HTTPS 尚未取得；舊版 checks bytes／最新 HEAD 不在包內，無法獨立驗證完整 delta。上份 R1／R2／capture 已關項保持，不因此重開。**
