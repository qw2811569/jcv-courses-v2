# 課程正式內容地圖（courses）

開工先讀這頁。這個資料夾是課程的正式內容根，自成一個 Git，分支 `live`。每次修改連接器會自動 commit，`history` 看紀錄，`undo` 退回任一步。下表路徑都在 `lecture/新手投資講座/` 底下，除非另外寫明。

## 先記住四件事

1. **改來源，不改成品。** `build` 從來源重產成品，成品一律寫到 `live-build/<目標>/`；`live-build/` 不進 Git，隨時可以重建。
2. **私人內容可以改，但不會因此公開。** 公開與否由 `publish` 的受信清單決定，這頁和內容檔都不能授權公開。私人講稿、備課頁、`.md` 備課檔、`課堂主稿.json` 一律不公開。
3. **改了也不生效、不要動的地方：** 程式（`.mjs`、`.js`、`.cjs`、`.py`、`.sh`、`package*.json`）、`frozen-inputs/`、根目錄的 `stock-reports/`、`podcast/`（P5／P3 研究凍結副本）、`完整備課網站驗收/`、`archive/`、`industry-map/`、`.git`。`build` 只用另外安裝的已審程式，內容根裡的程式不會被執行。
4. **9/29 原件保留。** `分享教材/` 現有檔案是 9/29 上課版，`build` 不覆蓋它們。目前沒有 12/19 定稿；要做 12/19 版，請本人先說改哪些內容。

## 內容地圖

| 要改什麼 | 改這個來源 | 公開性 | `build` 目標 → 成品（`live-build/<目標>/`） |
| --- | --- | --- | --- |
| 9/20 教案、投影、課後講義 | `課堂主稿.json`（`sections[]` 的 `title`、`lead`、`html`、`slide`、`question`、`answer`，另有 `qa`、`extensions`） | 來源私人（含講者提示） | `materials-920` → `classroom.html`、`after-class.html`、`pen-market-game.html`（公開候選）、`pen-game-control.html`（主持控制台，內部，不對外）；私人版另跑 `prep-920` → `private.html`、`一支筆市場遊戲-15分鐘教案.md` |
| 9/29 現場簡報 44 頁 | `分享教材/classroom.html`（70 頁母版的底稿）、`stock-game-929/scenario.json`、`assets/factor-event-study/*.json` | 講者用，不在公開清單 | `deck-929` → `presenter-deck.html`（講者登入）、`classroom-929-route.html`、`classroom-929.html`（內部）、`9月29日-現場簡報頁碼對照.md`（私人） |
| 現場簡報 PDF | 同上 | 內部 | `deck-929-pdf` → `classroom-929-route.pdf`（每頁 16:9） |
| 學員教材「估值三把尺」 | `估值三把尺_九堂互動課.html` | 公開候選 | `student-pages` → `valuation-ai-ccl.html`、`course-hub.html`；`student-pdf` → `valuation-ai-ccl.pdf`（A4） |
| 9/29 學員分享頁 | `分享教材/after-class-929.html`、`course-hub-929.html`、`market-observer-929.html` | 未核准公開（不在現行 publish 清單） | 沒有產生器，直接改 HTML |
| 9/29 四因子 20 例 | `assets/factor-event-study/*.json`（`path` 欄位只能指向同資料夾內的檔） | 不在公開清單 | `factor-929` → `factor-929.html` |
| 招生頁 | `新手投資講座-對外招生版.html`、`新手投資講座-報名資訊.html`、`新手投資講座-課程內容.html`、`新手投資講座-講師介紹.html` | 公開候選 | 直接改 HTML |
| 招生簡章 PDF | `新手投資講座-招生簡章-PDF版.html` | 公開候選 | `enrollment-pdf` → `新手投資講座-招生簡章.pdf` |
| 私人講稿與備課 | `奎叔完整備課-2026-09-15.html`、`presenter-sync/notes-private.json`（講者平板口條，`pages[].notes` 每頁一組字串）、`stock-game-929/現場操作.md`、`9月*.md` | 私人，絕不公開 | 沒有 `build`，直接改；但 `presenter-sync/notes-private.json` 修改後不會經 `publish` 自動同步到線上服務，須由 HA 複製到受控 `NOTES_FILE` 並重啟服務 |
| 一支筆遊戲題材 | `game-live/rounds.json`（`rounds[]` 每輪 `good`／`bad` 兩則消息） | 投影公開 | 跑 `materials-920` 確認講義、`prep-920` 確認教案；`publish` 只發布靜態教材，不會更新或重載 `pen-game` 線上服務（遊戲題材更新須走 repo PR、HA 執行 `site-tool.mjs runtime` 通過相容性檢查後重啟服務） |
| 萬海十輪遊戲 v2 | `stock-game-929/v2-mode/scenario-v2.json`（消息卡） | 學員看得到 | 沒有 `build`；`publish` 不會更新線上 `game-929-v2` 服務（更新消息卡須走 repo PR、HA 執行 `site-tool.mjs runtime` 並重啟服務）；`ohlc-2615-v2.json` 是真實歷史價，不改數字 |
| 產業地圖 | 不在可編範圍；研究判斷走提案簽核 | 要登入 | 沒有 `build`，不抓價、不跑地圖更新 |

`分享教材/classroom.html` 是 9/29 簡報的底稿，和 `materials-920` 從主稿產生的 `live-build/materials-920/classroom.html` 是兩個不同版本，不會自動同步。

`課堂主稿.json` 裡的 `<aside class="speaker-cue">`、`stageHtml`、`coach`、私人延伸只進私人頁；公開建置會先把它們剔除再讀，寫壞了也不影響公開頁。主稿新增欄位如果要出現在公開頁，請交開發端加進公開欄位清單。學員頁用 `publicStageHtml`，裡面寫「開場照念」「翻到投影」這類舞台指示，`build` 會拒絕。

## 公開網址與 QR

- `build` 會自動把公開與講者頁裡的網址改成新站：核准的頁換成 `https://mac-mini.taila0e378.ts.net/…`，沒核准的連結（舊站服務頁、持倉看板、私人 Artifact、一支筆主持控制台）直接拿掉；一支筆投影改輪詢 `/invest-class/api/pen-game/state`；簡報裡的遊戲 QR 和課後 QR 重新產生成新站網址。改完的處數記在收據 `links`、`qr`。
- 學員網址只有一個基底：`https://mac-mini.taila0e378.ts.net/`，只能用核可的 `/invest-class/…`、`/industry-map/` 路徑。網址和 QR 圖請用 `publish`、`qr` 拿，不要自己拼。
- 教材、投影與 QR 不寫 `127.0.0.1`、`localhost` 或任何埠號網址；那些是本機服務，學員打不開，有的還是私人資料。
- 9/29 原件裡的 `34-80-207-76.sslip.io` 是舊站網址。做新版時改成上面的 HTTPS 路徑，9/29 原件保留不動。

## 慣用格式

- 繁體中文、全形標點，數字與單位照原文寫法。
- HTML 只改字，保留原本的標籤、`class` 與 `id`；投影頁一頁是一個 `<section class="slide" data-slide>`。
- JSON 用 `replace` 換字串值最安全；改完必須是合法 JSON。
- 不加外部網址的字型、圖片或程式。PDF 在斷網環境產生，外部資源會被擋下並記在收據。
- 新圖片放進既有的 `assets/` 子資料夾，檔名用英文小寫和連字號。

## 工作範例：改一個詞並確認成品

1. `search`「虛構早餐店」，找到 `估值三把尺_九堂互動課.html` 的行號。
2. `replace` 把那段原文換成新文（原文要唯一）。
3. `build` 目標 `student-pages`，再 `search` 新詞，範圍 `live-build/student-pages/`。要紙本就再 `build` 目標 `student-pdf`。
4. 打開 `live-build/<目標>/build-receipt.json` 核對：`source_commit`（建置時的版本）、`source_matches_commit`（只有該版應有的輸入全部到齊、沒有多出、內容相同才是 `true`；`false` 時 `source_vs_commit` 分列缺少、多出、內容不同的檔）、每個成品的 `sha256`、PDF 的 `pages` 與 `blocked_external_requests`。
5. 確認無誤再 `publish`；改錯就 `undo` 後重新 `build`。

## 成品沒變或 build 失敗時

- `build` 失敗會回 `{"ok":false,"error":"<代碼>"}`，上一版成品原封不動。`live-build/_logs/<目標>.log` 只寫哪一步失敗和固定的診斷代碼，不含產生器原文。
- 常見代碼：`missing_source`（來源檔不見）、`build_step_failed`（產生器擋下；診斷 `json_syntax`＝JSON 壞了、`assertion_failed`＝產生器的檢查沒過，例如母版頁數變了、`missing_input`＝缺檔、`read_denied`＝想讀核准輸入以外的檔）、`unsafe_input_reference`（資料檔的 `path` 指到別處）、`public_link_check_failed`／`pdf_link_check_failed`（成品裡有不能給學員的連結）、`pdf_invalid`（空白、缺圖或缺本機檔）、`source_changed`（建置時內容一直在變，稍後再試）、`busy`（另一個建置在跑）。
- 只看代碼找不到原因時，請 HA 看內容根外的完整紀錄。
- 搜得到的字只出現在 `.mjs` 檔：那段文字寫在產生器程式裡，正式環境改不到，請本人交給開發端改。
- 有 `build` 目標的成品（例如 `分享教材/classroom-929-route.html`、`valuation-ai-ccl.html`）不要直接改：`build` 從來源重產，直接改的字不會出現在 `live-build/`。請改上表的來源。
