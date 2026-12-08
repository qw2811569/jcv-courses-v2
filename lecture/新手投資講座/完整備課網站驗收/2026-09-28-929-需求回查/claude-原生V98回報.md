# 9/29 備稿 V98 → 同一個原生 Artifact：結果

**結論：已發布，現在是 Version 98（`1790535989-bced`），仍是私人（private）。讀回兩份，去掉平台包裝後都和來源 `9a103683…` 逐 byte 相同。**
抽查沒找到會讓 9/29 講錯的矛盾，所以照 brief 發布，沒有停下。

收據：`.tmp/929-requirement-audit/native-sync-receipt.json`
證據檔：`.tmp/929-requirement-audit/v98-sync/`

---

## done

1. **來源 hash**：`prep-v98-source.html` 941,913 bytes，SHA `9a103683af1fa8c8e0f53ba06c9c030f79d8be0dcbb43f855e5b7cf71b0bbcad`，和 `docs/self-media/lecture/新手投資講座/奎叔完整備課-2026-09-15.html` 逐 byte 相同（`cmp` 無差異）。開工、發布前（03:06:22）、讀回後（03:06:41）、收尾（03:07:33）一共驗了四次，都沒變。

2. **V97 到 V98 到底改了什麼**：把 `prep-v97-before.html`（`0ccea038…`，就是線上 V97 的內文）和 V98 逐行比對，只有 13 處不同，沒有其他 bytes 被動到：

   | V98 行 | 改了什麼 |
   |---|---|
   | `:1044` | 「本業營益率」改成「**電子材料部門**營益率 1.7%→13.1%」 |
   | `:1049` | 視陽改成「仍在 9/27 全市場地圖第 18 名」；藥華藥另列「藥品／CDMO 方向第 7 名」 |
   | `:1057` | 七格因果鏈第 ⑥ 格：轉＝「新產品或**新業務**改變收入與本業獲利結構」（拿掉「經營改善」） |
   | `:1065` | 新增一段講者提示：第 8 頁看全市場收斂、第 23–24 頁講新排序；第 9–22 頁是 9/16 示範，只選 2–3 張講 |
   | `:1065` | 南亞籌碼口條：保留「我當時理解成塑化轉機、哥哥提過台塑加薪」，另外講明公告能驗證的是電子材料占比與部門獲利 |
   | `:1107` | 「優先看緯創」改成「用緯創做估值示範」 |
   | `:1115` | 分桌交接：舊的 after-class.html／market-observer.html 改成 9/29 課程總入口與 9/29 新版觀察表 |
   | `:1115` | 兩人練習：選股池改成南亞、聯茂、緯創、中砂、奇鋐等；四句改成和投影第 68 頁相同 |
   | `:1115` | 分桌追蹤清單補上南亞、中砂 |
   | `:1115` | 排名表下方加註：只有南亞、聯茂的轉因子已逐件對過原件，其餘 18 方向是研究初稿 |
   | `:1115` | 觀察器日期說明改成「估值價 9/18、轉因子 9/27 重判」 |
   | `:1115`（兩處） | 兩個 `market-observer.html` 連結改成 `market-observer-929.html` |
   | `:1115` | 刪掉 `document.getElementById('game-launch').addEventListener(...)`，因為頁面上已經沒有這顆按鈕，舊版一載入就會報錯 |

3. **和投影對口徑**：對照的是 `分享教材/classroom-929.html`，SHA `169d6688…`。VM 上學員實際會開到的那份，當下 hash 也一樣，所以學員看到的就是我對照的這份。
   - **「轉」的定義**：投影第 24 頁寫「已改變收入與本業獲利 20 分；方向已見、利潤未拆 10 分；只有舊業務漲價或訂單 0 分」。備稿 `:1057` 的新定義和這個一致。「經營改善」在備稿裡已經 0 處。
   - **南亞**：投影第 26 頁寫「部門營益率 1.7%→13.1%」，第 49 頁寫「才回頭問電子材料占比與獲利怎麼變」，都和備稿 `:1044`、`:1065` 一致。「本業營益率」已經 0 處。「塑化轉機」只剩 1 處，就是明確標成「我當時的理解」的那句。
   - **20 方向排名**：備稿兩張表（第 1–10 名、第 11–20 名），和投影第 24 頁逐列比對名次、公司、總分／轉，**20/20 相同**。視陽第 18 名（10／0）、藥華藥第 7 名（34／10）也都對得上。
   - **第 9–22 頁**：投影這 14 頁的頁首都寫「9/16 收盤估值示範（新版研究排序見第 24 頁）」，和備稿 `:1065` 那段提示一致。第 8 頁（66／66／54／47／44）和第 23 頁的研究順位，也和第 24 頁一致。
   - **分桌練習**：投影第 68 頁寫「賣什麼／誰付錢、哪個因子已發生、用哪把尺、下一個查什麼數字。同伴再問一個反證」，和備稿 `:1115` 的四句加一個反證相同。
   - **轉場順序**：投影第 47、48 頁都已經是「先看本人交易與籌碼，再用三把尺」。上一輪審查提的 P2-4 已經修好。
   - **連結**：線上的 `course-hub-929.html`、`market-observer-929.html` 都和本機 hash 相同。

4. **發布前讀線上**：先帶 `path=index.html` 讀一次，再做一次完整讀取，讓這個 session 算是看過這一版，才准發布。
   - 版本 `1790533211-39c3`（V97），標頭寫 `owned by you, private`。
   - 兩份都是 941,544 bytes，SHA `c1cb3284…`。去掉前面 355 bytes、後面 15 bytes 的包裝後，SHA 是 `0ccea038…`，也就是 V97 的來源。

5. **發布**：只帶 `url`（長網址）＋`file_path`＋`label`（「9/29 備稿：轉定義與南亞部門口徑」）。沒帶 icon、title、favicon、description、capabilities。工具回：`Published … (Version 98, version id 1790535989-bced)`，並寫 `This artifact is private`。沒有新建 Artifact，也沒有動分享設定。

6. **讀回比對**：
   - 長網址、短網址各帶 `path=index.html` 讀一次，存到兩個不同資料夾，是兩份獨立檔（inode 266881183／266881193）。
   - 兩份都是 942,283 bytes，SHA `07519af6…`。
   - 在兩份檔案裡各自找來源的完整 bytes：來源只出現 1 次，前面實際量到 355 bytes、後面 15 bytes（`\n</body></html>`）。
   - 去掉這些包裝後的 SHA＝`9a103683af1fa8c8e0f53ba06c9c030f79d8be0dcbb43f855e5b7cf71b0bbcad`，和來源相同。
   - 發布後又做一次完整讀取，標頭是 `version 1790535989-bced — owned by you, private`，`no contract pin · no runtime capabilities declared`。這份存檔去掉包裝後也等於來源。

7. **獨立開頁檢查**（`v98-sync/check-prep-render.mjs`，用 playwright 直接開讀回的檔案）：
   - 375×812、1280×800 兩個寬度：
     - pageerror 0、console error 0。
     - 頁面寬度剛好等於視窗寬（375／1280），沒有左右捲動。
     - 頁內錨點 23 個（不重複 17 個），全部找得到目標。
     - 有連到 `market-observer-929.html`，沒有連到舊觀察器。
   - **對照組**：同一支腳本拿去開線上舊 V97。兩個寬度都報 `Cannot read properties of null (reading 'addEventListener')`，也抓得到舊觀察器連結。這代表「頁面報錯」和「舊連結」這兩項檢查確實抓得到問題，不是寫錯了永遠綠。

## changed files

只寫在 `.tmp/929-requirement-audit/`（沒被 git 追蹤）：
- `native-sync-result.md`（本檔）、`native-sync-receipt.json`
- `v98-sync/before-v97/{index.html,full-read.html}`：發布前的 V97 讀回
- `v98-sync/readback-long/index.html`、`v98-sync/readback-short/index.html`、`v98-sync/after-full-read.html`：V98 讀回
- `v98-sync/dewrap.py`：量包裝前後綴、算內文 SHA
- `v98-sync/check-prep-render.mjs`、`render-check-readback.json`、`render-check-v97-control.json`：開頁檢查與對照組

來源檔、本機備稿、投影、hub、builder 都沒動。`git status` 乾淨。

## 小觀察（不擋發布）

- `prep-v98-source.html:1115` 還留一行 `document.getElementById("game-launch")?.addEventListener(...)`，會開 9/20 的 `pen-market-game.html`。但頁面上沒有 `game-launch` 這個元素，而且那行有 `?.`，所以什麼都不會發生，也不會報錯。下次改稿可以順手刪掉，台上看不到它。
- 備稿 `:1115` 兩人練習的選股池寫「南亞、聯茂、緯創、中砂、奇鋐，或其他想比較的公司」，和第 23 頁的研究順位前五名相同。

## risks

- **沒有用真的裝置看過 V98**：iPhone Safari、實體投影機、claude.ai 裡的畫面都沒看。收據能證明線上存的 bytes 和來源一樣，本機 Chromium 開起來也正常，但不能證明在那些環境裡顯示正確。
- **有兩項檢查沒做對照組**：舊 V97 本來就沒有左右溢出，也沒有斷掉的錨點，所以「溢出」和「錨點」這兩項沒被證明抓得到問題。它們回報 0，只能當輔助證據。
- **版本號 pin 沒更新**：`check-final-checklist.mjs` 把版本號釘在六份文件上。brief 不准改 production 檔，所以那六份還寫舊版號，不是 V98 `1790535989-bced`。
- 這個 session 對這個 Artifact 的監看，工具只回「arming in the background」，一直沒確認連上，所以**不能說有在監看**。

## next best step

root 把六份文件的版本 pin 改成 V98 `1790535989-bced`，同一個 PR 跑 `check-final-checklist.mjs`。9/29 開講前，用手機和投影機實際打開 V98 看一次。
