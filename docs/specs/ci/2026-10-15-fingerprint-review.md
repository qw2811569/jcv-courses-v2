# IMAP-R023 跨模型複審與開發機驗證

日期：2026-10-15(Thu)。Codex 複審 Claude Opus 的 `625f4b1`、`9b1a743`，base `dcc2904`；工作樹 `/mnt/data/worktrees/jcv-courses-fp`、分支 `feat/imap-fingerprint`。metadata 驗證 instance=jcv-code-dev、project=serious-courage-498515-g0，共用環境 revision 30 check PASS。這是開發機驗證；未部署、未開測試機、未呼叫 FinMind。

## 複審結論與必改 6 項

| 必改 | 原缺口與修法 |
| --- | --- |
| 1. 真正輸入內容 | 系統字型只有 fc-list metadata、已安裝依賴只有 package.json、symlink 只有 link 字串。補字型與 node_modules bytes、symlink 目標內容／斷鏈／循環拒絕；瀏覽器遵循 Playwright hostPlatform/revisionOverrides 的實際安裝目錄。外部 LD／Node／fontconfig override 路徑無法封存內容時以 UNSEALED_ENV_PATH 拒絕。 |
| 2. 空值與缺類別 | null 掃描看不到被刪掉的 key／空集合；補必需環境類別、每個 fixture、非空 sources、字型 fallback、四個 browser build。子目錄讀取失敗向上傳遞，拒絕部分 inventory。 |
| 3. 基線實質核對 | 不再只信 repeatability=PASS：自行核對兩輪 SHA 相同；逐一核對具名 fault suites、row id/metadata、case/check counts。缺失或 null/scalar receipt 一律拒絕。 |
| 4. 頁面資源閉包 | 補第二個以上 srcset 候選、同 tag 多個資源屬性，以及各 HTML/CSS/JS/SVG 檔案中的字面引用；外部或不存在的巢狀資源拒絕。動態組合 URL 的一般靜態解析不在保證範圍，browser route 仍阻擋跨 origin。 |
| 5. P1 空綠燈守門 | trace 不再清除初始化讀取，也不再讓 sourceManifest 自己的 inventory 讀取污染觀測清單。保留每類輸入的最小 mutation、空 fixtures／空 manifests／缺類別負例；修掉以全文搜尋 540 而誤撞 SHA 的脆弱斷言，改檢查實際 coverage。 |
| 6. 收據誠實 | 拒絕沿用時 statement 明寫未允許、不宣稱指紋相同；REUSED_BASELINE 仍只有 smoke 放 executed，540×2 放 reused 且 countedAsExecuted=false，保留遠端待驗。 |

指紋 schema 保持 v1，但新增欄位使舊 R023 fingerprint 無法直接沿用；新增來源／README 也會改 eligibility，須重新建立完整基線。沒有把舊基線追認為新格式。

## Drift 調查

原版在依賴安裝完成後，以三引擎 ×375×full、repeat 1 實跑（另有 390 reduce 與三個 fault suites）。6 組矩陣＋3 suites，774 checks、0 FAIL，exit 0；外層 wall 413.53 秒，receipt 的矩陣區間 elapsedSeconds=398。前後完整預設 fingerprint 均為 `3ff5420d70b2a2b204a0fd3c7b1e9109f8d4199c9dd957872ab61920be714cf1`，differences=[]。

**開發機未重現雲端那次 drift，根因未確認。** Firefox 安裝樹的 `.parentlock` 有 mtime 變化，但原本已存在且仍是 0 bytes；mtime 本來不納入指紋，不能拿它解釋漂移。雲端沒有保留第一次的起訖 manifests，不能證明是 symlink 時序或 harness 產物。本次沒有排除任何檔案、沒有放寬真輸入。

為後續定位補上 `fingerprint-start.json`／`fingerprint-end.json`，tree 保留逐檔 entries，drift 差異可落到具體檔案。快照置於 --out（本次 `.tmp/fingerprint-review/`），不進 results.json；原 drift gate 仍 exit 2、不寫成功 receipt。

安裝前曾有缺 ajv/playwright，以及 npm ci 未完成時的啟動失敗；均未進入瀏覽器，不列為瀏覽器 PASS。依 repo 規則完成 npm ci 後才取得上述正式重現結果。

## 驗證

依據：主工作區 `docs/specs/ci/2026-10-15-browser-validation-synthesis.md`、`2026-10-15-browser-validation-r1-codex.md` §2；雲端交接 `/home/chenkuichen/app/test/.tmp/cloud-shared/intake/imap-charts-v3-imap-fingerprint-reuse/handoff.md`。

施工修正 commit：`7f811fdaaef55dd5c61dc790d6a9175b2c5dcba5`。

| 檢查 | 結果 |
| --- | --- |
| 原版新守門測試 | 95/95 PASS |
| 新增負例對原版 | 11 個實質負例會紅；另發現一次 SHA 偶然包含 540 的原測試誤報，已改結構檢查 |
| 最終三份守門測試 | 108/108 PASS，124.34 秒；含平台 revision override、空值與真讀取 trace |
| trace mutation | scratch 中移除 judgment 登錄 → exit 1，明列該 judgment 路徑；還原 → exit 0。scratch 排除它自己的 .tmp 複本，production trace 沒有新增該過濾 |
| 空／不存在的 CLI selections | 5/5 在開跑前拒絕，沒有產生 receipt |
| npm test | 64/64 PASS；check:frozen 105 檔 PASS；wall 26.58 秒 |
| npm run test:imap | 495/495 PASS；wall 175.17 秒，五份 boundary receipt bytes 還原相等 |
| 原版 drift 重現 | 6 矩陣＋3 suites，774 checks，0 FAIL；未漂移 |
| 修正版 smoke | 27 矩陣＋3 suite 紀錄，3,024 checks、8 FAIL，exit 1；wall 1,289.44 秒（21分29秒，含准入等待與起訖指紋）；receipt 區間 1,246 秒。WebKit fault suite 有未完成／超時 FAIL，不宣稱其完整 fault 覆蓋。未重試 |

原始證據位於 `.tmp/fingerprint-review/`：guards-original.log、guards-regression-before.log、guards-final.log、trace-mutation-{red,restored}.log、invalid-selection.json、npm-test.log、test-imap.log、boundary-restoration.json、repro-ready/、before.json、after.json、smoke/、smoke.log。niceness 抽樣 7 個本輪 harness/browser processes 全為19，見 nice-evidence.json。

煙霧首筆失敗的 evidence 為 `{redrawn:true,before:19,after:19,animationRestart:false}`，即重繪與元素數量成立，但取樣時未看到 running animation。已看 F3 真截圖，圖表存在；截圖不能證明重播動畫曾啟動。相對 base，renderer、checks.mjs、replay-mutation.mjs 都沒有變動，亦不足據此斷定是負載造成。保留此 FAIL，不能宣稱煙霧全綠。

修正版煙霧起訖 fingerprint 完全相同，沒有 SOURCE_DRIFT／FINGERPRINT_DRIFT；互動／工具 FAIL 與指紋完整性分開記錄。實際結果 SHA：`bcb72ca587b2472ed50d844dcc6830efb5e3e30a9e7ea62a2c0519572d0d53ab`。整體結論：**必改已修、單元／整合綠；煙霧不通過，drift 根因未定**。

| Case | FAIL |
| --- | --- |
| full-chromium-375-normal | F3.replay：沒有觀測到 running animation |
| early-snapshot-firefox-1440-normal | B1/E1/G2.replay：observer cleanup 超時（3項） |
| early-snapshot-webkit-375-normal | D1.replay：observer cleanup 超時 |
| early-snapshot-webkit-390-reduce | query.more：原3秒 centerClick hit-test 超時 |
| all-negative-webkit-1440-normal | parallel.group-selection：interaction failed or timed out |
| probes-webkit | probes.completed：suite 未完成／超時 |

## 給 Claude 的未決事項

1. 雲端首輪 drift 缺原始快照，請保留未解狀態；下次以新起訖 manifests 定位後，才決定精確 runtime artifact 排除或調整寫入位置。本次不背書已修根因。
2. 是否把 smoke all-negative 改成 long-name／調整寬度，屬既定覆蓋政策選擇；本次保留已實作的 375/1440＋390 reduce 與三 fixtures。
3. 本輪8項 FAIL 的動畫／互動時序、observer cleanup、probe 未完成等產品或 harness 原因待 Claude 複核；不降低斷言、不以單次後續成功抹去。
4. OS 套件清單不是整個 OS image 的 bytes 簽章：套件管理外的 system library／driver 原地覆寫仍可能漏掉；相同指紋不保證所有時序／負載／GPU 行為相同。另 G2≤360／E1≤420 的獨立 audit 是否納入沿用基線條件，仍待政策決定，本次沒有把它冒稱已核對。SHA 封印不是簽章，沿用仍依賴 private 主機／收據權限。

本次未跑新的 540×2 完整矩陣，沒有建立可供實際沿用的新完整基線；REUSED_BASELINE 成功路徑以合成全覆蓋收據守門測試驗證，不能當作新的完整瀏覽器驗收。測試機 REMOTE_FIXTURE／REMOTE_CURRENT 仍另案驗收。

## 最終收據與原件封存

本次完整 current fingerprint 封印有效、unknowns=[]；真 smoke 的 verifySmoke 明確拒絕 FAIL count 8／NOT_ALL_PASS。實際 reuse receipt 為 FULL_RUN_REQUIRED，executed=27矩陣＋3 suite紀錄／3024 checks／8 FAIL，reused=null；沒有把舊基線加算進本次實跑。

機器可讀摘要與逐件 SHA：[evidence/2026-10-15-fingerprint-review.json](evidence/2026-10-15-fingerprint-review.json)。

原始收據、起訖逐檔 manifests、log、FAIL 截圖已封存到工作樹外：`/home/chenkuichen/app/test/.tmp/fingerprint-review-20261015/2026-10-15T113841Z-native.tar.gz`；SHA256 `22cfaaf2d37062bb30dba35a15ecbe942cb41878e090fdcc623bf4a66f2ca00d`，7159887 bytes，tar readback 90 entries。

推送前確認 repository private=true、webhook=0。開發機驗證與封存完成時間：2026-10-15(Thu) 19:39:49 CST，早於00:30截止。
