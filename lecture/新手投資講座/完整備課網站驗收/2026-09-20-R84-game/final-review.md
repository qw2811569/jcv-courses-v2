# 一支筆遊戲 · 最終關閉回報

2026-09-20 · claude-opus-5 · 逐項用現行檔實測，不引用舊 snapshot。
沒有改任何實作檔、沒有 commit／push、沒有部署、沒有重發 Artifact。

版本釘住（本報告的全部結論只對這幾個雜湊成立）：

```
server.mjs        36e42f7aee8104b9
controller.html   2f7ee2fb7ac908ce
projection.html   （scene-label 版）
remote-deploy.sh  31d657e824ea1671
私人講稿           bec5fd0f46437d25929fc2f9cd614c38a4b74844e82cd91f3fcfd64de39f066e
```

---

## 一、Artifact：版本沒動，仍是 Version 90

私人講稿 `奎叔完整備課-2026-09-15.html` 與 `2026-09-20-R84-game/native/frozen-source.html`
**逐 byte 相同**（`bec5fd0f4643…`），所以先前那次發布仍是現行版本，**不需要重發**。

```
Version 90 / 1789874411-814c
prefix 355 + core 2,533,865 + suffix 15 == readback 2,534,235
core SHA-256 == frozen-source == freeze.json 宣告值
```

收據在 `完整備課網站驗收/2026-09-20-R84-game/native/`：
`native-receipt.json` · `byte-verification.json` · `readback.html` · `embedded-image-audit.json`。

遊戲玩法在 V90 之後才定案的那些改動**都只動到 `game-live/` 與 VM，沒有動私人講稿**，
所以 V90 沒有因此過期。

---

## 二、本輪關閉的項目（逐條實測）

### /control 預讀 —— 關閉

這是我上一輪列的「唯一尚未修的實際項」。現行 `controlState` 只在
`['ready','settled']` 且 `round<5` 時填當輪那一格，並用解構把 `settlementPrice` 拿掉。
實測一整場：

```
ready    options: [0]{round,good,goodFactors,bad,badFactors} [1]null [2]null [3]null [4]null
         整包含 settlementPrice? false
news     options: 全 null                      ← 不提前給下一輪
R1 發布前 options[0] = 通路回報試用人數增加…     ← controller 讀這格
R2 發布前 options[1] = 大客戶完成第二階段驗證…
R3 發布前 options[2] = 新產線良率改善…
R4 發布前 options[3] = 新合約同一款筆的售價調高…
R5 發布前 options[4] = 新一期財報公布…
revealed control options: 全 null；public revealedRounds 5 筆、每筆含 unchosen ✓
```

**最值得講的是沒有壞掉的那件事**：陣列仍然是五格、索引對齊，
所以 `controller.html` 的 `options[s.round]` 每一輪都還是落在正確那格。
如果當初改成「只回一個元素的陣列」，第 2 輪起就會抓到 `undefined`——
這個改法避開了那個坑，我逐輪驗過五輪都對得上。

沒有加任何登入。

### 校準：新測試真的有牙

我把 `controlState` 還原成「五輪全給」再跑測試：

```
✖ public state does not leak options, future prices, or unchosen news
✔ 其餘五支
tests 6  pass 5  fail 1
```

**只有 leak 那一支變紅**，歸因精準，不是全紅也不是全綠。

### symlink regression —— 關閉，而且也有牙

`server.test.mjs` 現在有 `direct entry through a symlink starts the real HTTP server`：
`mkdtemp` → 真的 `symlinkSync` → `spawn(process.execPath,[linkedServer])` →
**從行程外**打 HTTP 確認有在聽。

校準：把 `fs.realpathSync(process.argv[1])` 還原成 `path.resolve(...)`：

```
✖ direct entry through a symlink starts the real HTTP server
   AssertionError: symlink entry exited early (0)
tests 6  pass 5  fail 1
```

失敗理由正是事故的簽名——**exit 0 但沒在聽**。這支測試抓的是那個缺陷本身，不是別的東西。

### N1 免責聲明被 CSS 藏掉 —— 關閉

span 改成 `scene-label`，不再被 `body.revealed .caption{display:none}` 命中。
1280×720 的揭曉截圖上，header 讀得到「股市小劇場 · 一支筆 ｜虛構情境」。

### N2 揭曉 720 沒有收據 —— 關閉

`projection-revealed.png` 現在是 **1280×720**（11:24:54，覆寫過），
`browser-live-final.json`：`ok:true` · `errors:0` · `overflow{width:1280,height:720}` ·
`rounds:5` · `contexts:2`。**我用眼睛看過那張圖**：五列全進、無溢出，
只有第 5 輪那則折成兩行（與先前算的一致）。

### F4 收盤價 —— 關閉

先前程式改了卻被同一條 CSS 蓋住，現在截圖上真的顯示「10 元／收盤價」。

### 免登入 —— 關閉

`controller.html` 的 `token` / `Bearer` / `Authorization` / `sessionStorage` / 「控制碼」
殘留全部 0；端到端不帶任何標頭跑完五輪＋揭曉，全程 200。

---

## 三、目前沒有「現在就壞」的未修項

上一輪那一個實際項已關。剩下的都是**條件成立才會發作**，現在不會：

| | 狀態 | 什麼時候會發作 |
|---|---|---|
| `sameOriginHeaders` 比 `parsed.host`（含埠） | 潛在 | 反向代理改送 `$http_host`、或前面再加一層代理時，HTTPS 會全數 403。現行 `proxy_set_header Host $host` 不含埠，踩不到 |
| `location ^~ /api/pen-game/` 未套 `limit_req` | 潛在 | 主設定檔有 `jcv_dev_rate` zone 但這個 location 沒引用 |

部署腳本（`31d657e8`）先前提過的四項，現況如實回報，**都不擋這次上課**：

- `test -s /tmp/pen-game-route-check`（第 73 行）仍在 `if ! curl` 之外：
  curl 拿到 200 但 body 為空時會直接中止，**跳過回滾**。
- `PREVIOUS=$(readlink -f "$BASE/current" || true)`（第 9 行）未改：
  GNU 的 `readlink -f` 在最後一段不存在時仍會印出路徑，
  「第一次部署失敗後再跑第二次」那個狀態下會建出自指連結。
- 第 56 行仍是 `sleep 1` 固定等待，不是就緒檢查。
- `service.env` 仍不在 `manifest.sha256`（0 次），是唯一沒經內容定址就寫進 `/etc` 的檔。

---

## 四、界線

- 全部在本機以動態埠、`mktemp -d` 沙箱實測，**沒有經過 nginx、沒有連 VM**。
  「正式 VM 正跑最後五輪」我沒有獨立驗證，以你和 root 的回報為準。
- 我看的是 `browser-live-final.json` 的摘要欄位與四張截圖，
  沒有重跑瀏覽器測試本身。
- `projection.html` 的結論來自 scene-label 版與那張 720 截圖；
  舊 snapshot 的結論不再引用。
- Artifact 的版本號取自先前發布與回讀結果，未用第二條獨立管道交叉驗證。
