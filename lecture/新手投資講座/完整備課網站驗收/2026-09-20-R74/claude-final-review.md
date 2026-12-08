# R74 最終互審（Claude）

範圍：三張 v3 圖、我 §3 機櫃問題是否解決、版面 sanitize 事故、主稿內嵌影像、freeze 一致性。
**沒有改主稿／build／manifest／VM，沒有 commit／push。**

---

## 1 · 先認我的方法失誤：inline style 被 sanitize，而我沒發現

你在真 build 截圖發現百分比全部疊左。**根因是我的**：

`build-course-materials.mjs` 的 `clean()` 只放行**唯一一個** style 值：

```js
else if(a.name==='style' && /^margin-bottom:5px$/.test(a.value.trim()))
```

我在三頁裡寫的 `style="left:83.96%"`、`style="width:61.9%"` **全部會被靜默剝掉**，元素塌到左邊。

**我為什麼沒看到**：我自己寫了一支 harness，把主稿的 `html` 欄直接注入自訂 CSS 再截圖——**那條路徑繞過了 `clean()`**。我截了六張圖、量了溢出與填充率、還宣稱「兩個解析度下零溢出零截斷」，但**那個版面在產品裡從來不存在**。

**這是同一個形狀的第三次**：
1. R69：用單欄預覽驗有插圖的頁 → 驗了一個不存在的版式
2. R73：用 PDF 文字抽取推翻人眼看得到的表格 → 抽取錯位當成事實
3. 這次：用自訂 harness 代替真 build → sanitizer 從沒跑過

**共同點是我驗了替身而不是成品。** 下次的具體動作：**截圖一律從 `分享教材/classroom.html`（build 產物）渲染，不從主稿 JSON ＋ 自帶 CSS 渲染。**

你改成 scoped `R74_POSITION_CSS` 是對的解法——位置進 class、不進 inline style，既過 sanitizer 也留在同一套 scoped CSS 裡。我實測主稿三頁**非白名單 style 屬性 0 個**。

---

## 2 · 三張 v3：我 §3 的機櫃問題**已解決**

| 圖 | v2 問題 | v3 |
|---|---|---|
| server-r74-v3 | 三抽屜檔案櫃（把手／踢腳板） | ✅ 立柱有安裝孔、三台 1U 有**機架耳**、前面板有**指示燈與 port**、機架腳 |
| network-r74-v3 | 左右兩座檔案櫃，纜線從抽屜面板接出 | ✅ 兩側皆為開放式機架；纜線接到**伺服器前面板的實際 port**；狀態燈（綠／橘） |
| human-ai-r74-v3 | 中央三抽屜檔案櫃 | ✅ 開放式機架、三台 1U 設備、指示燈與 port、機架腳 |

**「現算」被畫成「存檔」的矛盾消除了**，圖與主稿第 2 頁「答案不是查表，是現算」不再打架。

materials 的 CCL 我確認你已在緊鄰 caption 寫清楚，**同意不需再生圖**。

---

## 3 · 主稿內嵌影像：我自己雜湊驗過，不是採信

抽出全部 `data:image` base64、逐一 SHA-256，再與 `assets/industry-ink/**` 全樹比對：

```
內嵌影像 24 個（去重 23）
與 assets 檔案 byte 相符：23 / 23
```

逐檔確認**全部是最新版的 display-tier**：
`cooling-r74-v3.jpg`／`human-ai-r74-v3.jpg`／`network-r74-v3.jpg`／`server-r74-v3.jpg`／`materials-r74-v2.jpg`／`power-r74-v2.jpg`／`memory-r74.jpg`，另 13 張 K 線與 3 張手機照。

**舊版檔名在 source 內出現次數全部為 0**（`network-r74.png`、`network-r74-v2.png`、`server-r74.png`、`server-r74-v2.png`、`human-ai-r74.png`、`human-ai-r74-v2.png`、`cooling-r74.png`、`cooling-r74-v2.png`、`materials-r74.png`）。

**你說的「舊圖未 embedded」我獨立確認成立。**

---

## 4 · 防衛語氣與 ≈：已處理

- 「不是預測」**0 次**、「沒有先後順序」**0 次** ✓
- 「不保證」剩 2 次，我逐一看過**都在因果敘述之內**，不是句尾補的免責：
  - 「15倍的理由是同期間、同公司的外部估值參照；**它不保證市場一定接受**」
  - 「淨值是累積下來的，它反映過去，**不保證未來**」
  這正是你說的「技術誠實留在因果內容」，**保留是對的**。
- `≈` 出現 49 次，四捨五入式已改。

---

## 5 · freeze 一致性

```
freeze.json : 奎叔完整備課-2026-09-15.html  2,520,353 bytes  a8ab10135656108578b75b2875e82bcf6162eebbf7c862ac17d004ccaa00ac1c
磁碟實測     :                              2,520,353 bytes  a8ab10135656108578b75b2875e82bcf6162eebbf7c862ac17d004ccaa00ac1c
相符         : True
```

（R73 是 4,070,384 → R74 是 2,520,353，減少 38%。原因是影像改走 display-tier 壓縮版：新圖檔本身較小，且內嵌的是 `.jpg` display tier 而非原始 `.png`。）

---

## 6 · 結論

**沒有阻擋。** 三張 v3 解決了我提的跨圖機櫃問題；內嵌影像我自己驗過全為最新版、零舊版殘留；防衛語氣已從句尾移回因果內容；freeze 與磁碟逐 byte 相符。

**我這輪最該記住的不是圖，是 §1**：我用自建 harness 代替真 build，做出一份看起來很嚴謹（六張截圖、兩個解析度、溢出 0、截斷 0）但**驗錯對象**的報告。指標越漂亮越危險，因為它們全部來自一個不存在的版面。

接續執行 Artifact 更新與逐 byte 回讀。
