# IMAP v3.1 稽核第 1 輪：Codex 功能／端到端

日期：2026-10-10(Sat)。本報告只稽核與建工具，沒有修產品程式、部署、SSH 或操作 staging／production。另一個 Codex 負責測試環境，未介入其範圍。

受測基準：`feat/imap-charts-v3` 的 `ec13f93`，於既有 `/home/chenkuichen/app/jcv-courses.worktrees/imap-charts-v3` 建立 `feat/imap-v3-audit`；原 worktree 乾淨，主工作樹既有 dirty／untracked 檔案未改。native metadata 確認 `jcv-code-dev`／`serious-courage-498515-g0`；shared-context check PASS，revision 5。開工 `df -h /`：242G／used 220G／avail 23G／91%。

先讀：主工作樹 Claude C-01～C-13 報告 SHA256 `43850586205e631087e79417c9d0931c53876437ac1fbfd0ec14ef8ff4375cd3`；本分支 `schema/page-v3-design.md` SHA256 `c7e41287062300cd705df3eecf2fd1d1f2ed7f13c32cf2308ca67bcfbad3a7a7`。套用 codebase-memory skill，但本 session 無可呼叫 graph／coverage 工具，採 bounded source read／rg：page-v3、chart-data、charts client、page-v2-client、packet validation/projector、market-summary、publisher 與 release manifest；沒有宣稱全 repo graph 完整性。

## 工具與重跑

```sh
node scripts/imap/e2e/run.mjs --out .tmp/imap-e2e-audit-r1 --repeat 2
```

入口與選項：[工具 README](../../../../scripts/imap/e2e/README.md)。每輪 7 個資料情境 × 3 引擎 ×（9 寬度＋1 reduced-motion）＝210 組矩陣＋3 個故障注入 suite；兩輪共 420 組矩陣＋6 suites。三引擎有獨立 loopback server；只用 frozen bytes 與明確 synthetic mutation，非目標 origin 請求會被阻擋，不跑 assembler pipeline、不呼叫 FinMind、不取新行情。

完成結果：每輪 **15,951 項檢查／832 個 FAIL**；兩輪合計 31,902 項、1,664 個 FAIL，耗時 **1,374 秒（22 分 54 秒）**。FAIL 是跨尺寸重複斷言，不是 832 個獨立 bug。兩輪完整 JSON bytes 相同，SHA256 都為 `3efdd7b51fb3448cf64d651f7eaef44b68f580c4ab75545b596bb95b44bf766e`，repeatability PASS。執行 exit 1 是既有產品缺陷的預期結果，非工具中斷。

新發現 **X-01～X-08 共 8 項**（7 個矩陣問題＋1 個 source／DOM 鍵盤問題）。[逐項 PASS／FAIL 摘要](evidence/2026-10-10-v31-codex/matrix-summary.md)、[完整第 1 輪 JSON](evidence/2026-10-10-v31-codex/results-run-1.json)、[兩輪收據](evidence/2026-10-10-v31-codex/matrix-receipt.json)、[補充 receipt](evidence/2026-10-10-v31-codex/supplement.json)；原生全部 Markdown／截圖位於 worktree `.tmp/imap-e2e-audit-r1/run-1/`、`run-2/`，Git 留 13 張選定截圖，未複製整包 PNG。

前 10 類 FAIL（每輪；兩個 reader 型別 guard 合併為同一 X-05）：

| 項目 | FAIL 次數 |
| --- | ---: |
| 重現 C-01：個股報酬長小數 | 210 |
| X-02：平行圖重播丟失選取強調 | 210 |
| 重現 C-02：G2 文字重疊 | 154 |
| X-01：錨點未展開明細 | 105 |
| 重現 C-04：E1 高度超過稽核門檻 | 84 |
| X-03：F3 字級不足 10px | 42 |
| X-07：B1 股名重疊 | 11 |
| X-06：Firefox E1 軸文字重疊 | 7 |
| X-05：空字串報酬／布林收盤被接受 | 6 |
| X-04：早版對帳不一致仍只顯示正常 | 3 |

最終工具契約測試 **6/6 PASS**。最終來源另跑 full fixture 三引擎全部 30 組尺寸／motion＋3 suites，**33 個 case JSON 全部與主矩陣相同**；字級 gate 使用 10px（僅 1e-6 浮點容差），沒有將 9.99px 當成合格。[最終來源相容性](evidence/2026-10-10-v31-codex/final-compatibility.json)、[補跑收據](evidence/2026-10-10-v31-codex/final-full-profile-receipt.json)。最終 wrapper 的 redaction／target-clock 相容性另跑 Chromium 320／1280／390-reduce＋注入 suite 兩輪，case JSON 與完整矩陣對應項逐一相同；兩輪指紋一致。URL 模式另用 loopback＋0600 dummy Basic Auth 檔重跑兩輪，指紋一致、auth canary 外洩 0。URL target 與 local full 混跑也完成兩輪，315 項／11 FAIL 每輪、指紋一致且 auth canary 外洩 0；target 與歷史 fixture 的時鐘分開。[混跑 Auth 收據](evidence/2026-10-10-v31-codex/target-mixed-loopback-auth-receipt.json)。這些補測不代表實際 staging auth。[相容性收據](evidence/2026-10-10-v31-codex/final-tool-compat-receipt.json)、[URL／Auth 收據](evidence/2026-10-10-v31-codex/target-loopback-auth-receipt.json)、[6 項工具測試](evidence/2026-10-10-v31-codex/tool-tests.log)。

環境：[browser versions](evidence/2026-10-10-v31-codex/browser-versions.json)：Node v24.13.1、Playwright 1.59.1、Chromium 147.0.7727.15、Firefox 148.0.2、WebKit 26.4，Linux x64；WebKit 不是本人 Safari 實機。

## 新發現

嚴重度：P1＝阻止可靠使用；P2＝可見功能／呈現缺陷；P3＝防禦性資料 guard 或低影響邊界。以下為本輪 Codex 新項；Claude 已列的 C-xx 不另改編 X。

| 編號 | 嚴重度 | 問題 | 證據 | 重現 | 建議修法 |
| --- | --- | --- | --- | --- | --- |
| X-01 | P2 | 桌機「查看明細」只跳到正確列，研究內容仍收合，需再點一次 summary | `details.anchor`：hash 正確但 open=false；`render/page-v3.mjs:86` 只有 href，client 沒有展開 handler | full／桌機，點第一筆「查看明細」；看研究段落仍隱藏 | hash 導航時開啟對應 details 並處理直接 hash 進站；若產品只要定位，改清楚的連結文案與驗收契約 |
| X-02 | P2 | E1 選方向後點圖空白處重播，線條強調歸零；下拉／readout 仍保留選擇，三者不一致 | `parallel.replay-selection`：selected 塑化、highlighted=false；`page-v3-charts.js:119` 的重繪清空 SVG，`376–381` 沒有重套 pinned | 下拉第二方向 → 點 E1 左上空白區；讀值不變但圖回到全部線／第一名 | 重繪後重新套用 pinned／picker 狀態，或明確同時清空三者；補同一互動回歸 |
| X-03 | P2 | F3 某些寬度文字低於 10px，既有 guard 未覆蓋 ECharts SSR 的 inline font | `F3.font-min-10px`；320px SVG 文字約 8.74px；`page-v3-chart-data.mjs` SSR text 使用 font style，`page-v3-charts.js:fitText` 只設 font-size attribute | full／320px 三引擎，或桌機 1024px 的窄圖卡；量 text getScreenCTM × computed font-size | 在允許的文字層調整 SSR font style／guard 優先序，保留幾何骨架；同時測手機與桌機雙欄窄卡 |
| X-04 | P2 | status 早／全市場比較不一致仍只顯示「正常」，reader 忽略 earlyMismatch／earlyConfirmed | `status.early-mismatch`；`page-v2-client.js:8–20` 未讀旗標；`pipeline/publish.mjs:112,116,178` 成功發布仍可 normal 並帶 earlyMismatch 與 pending 通知 | 注入 activeReleaseId 正確、deadline 未過且 status normal、earlyMismatch true；重載看狀態燈 | 保留「full 已發布」語意，同時明示對帳不一致／待核對；不要把正常發布與早版數字一致混為一件事 |
| X-05 | P3 | 個股 reader 的 Number() coercion 把空字串報酬與布林收盤當合法數字，顯示空的 `%` 或 `true` | `query.guard.blank-return`／`query.guard.boolean-close`；`page-v2-client.js:80–82` 只檢查轉型後 finite／正數 | 注入單筆 totalReturnPct `""` 或 close `true`，按載入；畫面接受而未出可見失敗 | 先限制數字／契約允許的 numeric string 型別與格式，再 finite／正值檢查；null 缺值繼續允許。此為注入防禦邊界，不是正式現有資料已含這些值 |
| X-06 | P2 | Firefox 320px 的 E1 軸名與上限「20」互相壓住 | `E1.text-overlap`：轉／缺／漲／財／估值／催化與各軸 20 有交集；既有放大字級後沒有文字避讓 | full／Firefox／320px；捲到 E1，看軸名與上限 | 在文字位置／必要 layout 層保留放大字級並避讓；Firefox 另做中文字 metrics 回歸 |
| X-07 | P2 | 全部負估值時 B1 多個股名互相重疊，散點標籤未處理同高度／相近分數 | `all-negative` 的 `B1.text-overlap` 與圖卡截圖；`page-v3-charts.js` 固定 y−12，x 又夾在 100～330 | all-negative／320px；捲到 B1；同一 −50% 高度的多個名稱壓在一起 | 對需標示的點做 deterministic 文字避讓／必要旁注；不改點的真實座標，不把標籤碰撞與 C-13 參考線交叉混算 |
| X-08 | P3 | 六張圖有 click 重播但沒有鍵盤重播入口／handler | source `page-v3-charts.js:117–133` 只設 cursor 與 click listener；補充 DOM receipt 六個 `*-chart` tabIndex 都是 −1，沒有 tabindex；此為 source＋DOM 新項，不計入矩陣 832 個 FAIL | Tab 巡過頁面後無法停在重播入口；原始碼也沒有對應 Enter／Space handler | 提供可聚焦的「重播圖表」button 與 Enter／Space；不以 role=img 的 SVG 本身假冒鍵盤按鈕 |

## 重現 Claude 已列項

- **重現 C-01**：`query.numeric-format`，2330 報酬仍顯示原始長小數，三引擎皆可重現。未另列 X。
- **重現 C-02**：`G2.text-overlap`，中央兩行重疊；部分尺寸亦有「優先研究／條件追蹤」標籤碰撞。仍歸同一圖卡文字 layout 項。
- **重現 C-04**：`E1.proportion`，1280px 的 SVG 約 824 × 659.2px；超過本工具 560px 最大高度稽核門檻。
- **C-03 的量測**：768px G2 可量到約 696 × 556.8px；預設 560px 門檻尚不會判 FAIL，不能說工具已解決它；此為已知視覺比例問題，修正仍需設計驗收。
- C-05～C-12 文案／缺總分柱／手機 tooltip 等依 Claude 原清單留給合併。程式中的 D1 `isTotal=false`、舊 legend 與 `<title>` 可對應其發現；本輪不把 source read 宣稱成新跨裝置視覺驗收。C-13 的文字與參考線交叉未建立獨立自動斷言。

選定截圖：[X-01 錨點](evidence/2026-10-10-v31-codex/screenshots/X-01-anchor.png)、[X-02 重播](evidence/2026-10-10-v31-codex/screenshots/X-02-replay.png)、[X-03 F3 小字](evidence/2026-10-10-v31-codex/screenshots/full-chromium-320-normal-F3.png)、[X-04 狀態](evidence/2026-10-10-v31-codex/screenshots/X-04-status.png)、[X-05 非法型別](evidence/2026-10-10-v31-codex/screenshots/probes-chromium-query.guard.boolean-close.png)、[X-06 軸文字](evidence/2026-10-10-v31-codex/screenshots/full-firefox-320-normal-E1.png)、[X-07 股名](evidence/2026-10-10-v31-codex/screenshots/all-negative-chromium-320-normal-B1.png)、[C-01](evidence/2026-10-10-v31-codex/screenshots/C-01-query.png)、[C-02](evidence/2026-10-10-v31-codex/screenshots/full-chromium-1280-normal-G2.png)、[C-03](evidence/2026-10-10-v31-codex/screenshots/C-03-tablet.png)、[C-04](evidence/2026-10-10-v31-codex/screenshots/full-chromium-1280-normal-E1.png)。

## 資料與路徑查核

full／early-snapshot 使用 preview 原 bytes，release 五筆 SHA256 全一致；公開 release 共六檔（index、packet、release、stocks、InterVariable.woff2、OFL.txt），status 是站層獨立檔。synthetic fixture 重新寫自己的公開 manifest，沒有覆蓋原件。code bundle 含 runtime／研究 references，不等於對外檔案允許清單。

early-snapshot 的 packet 與全市場日期同為 **2026-10-08(Thu)**。`early-previous-day` 才把全市場／個股日期標 **2026-10-07(Wed)**；沿用原股票數值，未宣稱真 10/07 行情。F3、全市場 KPI 與 lazy query 應對照不同日期，不把前一日資料假裝當日。判斷／規則／資料日期按不同口徑顯示。

現有方向篩選只顯示代表股；核對核准 `2026-10-09-c.json` 後，20 方向 members 都是 singleton representative，因此本輪不列 bug。`packet-projector` 不公開 members；未來若判斷包增列 members，需另設計 reader 公開映射，不得直接拿未公開研究欄位擴張頁面。

快取需求：可變 status 必須 no-store；current HTML／stocks 必須 no-store 或 revalidate，不可長效 immutable。字型與 OFL 必須自站、正確 MIME、繼承 auth；只有以內容固定的歷史 release 路徑才可另訂長效快取政策。工具目前在 loopback 模擬這些 response headers，未查現場 nginx，所以沒有對正式 header 判 PASS。歷史 release URL／真正 Basic Auth／TLS／nginx deny 清單仍由另案 staging/native 驗收。

補充離線 receipt 亦使用與 publisher 一致的 `normal`＋`reasonCode=OK`＋`earlyComparison.state=earlyMismatch`＋`notificationPending=true`，確認 X-04 在旗標／comparison 一致的狀態下仍出現；不是靠互相矛盾的 flags 推論。

## 界線與接續

本輪工具通過不代表產品完美；缺陷清單合併後另派修正，再用相同 offline fixtures 與測試站 target 重跑。這次不操作測試站、正式服務、timer、Notion、行情來源、研究 canonical 或原封存。

尚未涵蓋 iPhone／Mac Safari 實機、螢幕閱讀器、正常 deadline 自然流逝／30 秒輪詢的長時間觀察、實際 staging/native auth／cache readback。幾何量測完成動畫才判斷；原生 Tab 只保證本引擎實際走到的焦點可見，不等於全部連結可及性簽字。
