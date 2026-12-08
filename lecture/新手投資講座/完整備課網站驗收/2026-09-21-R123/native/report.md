# R123 · Claude 原生 Artifact 同址同步

- 執行者：Claude Opus 5（`claude-opus-5`），單人 lane，未派工、未降級
- 工具：Claude 原生 `Artifact` 工具（`publish` / `read`），無 curl、無瀏覽器
- 記錄時間：見 `native-receipt.json` 的 `recorded_at`
- 結果：**PASS**

## 1. 來源凍結

| 項目 | 值 |
| --- | --- |
| canonical | `docs/self-media/lecture/新手投資講座/奎叔完整備課-2026-09-15.html` |
| bytes | 2539854（＝ brief 凍結值） |
| SHA-256 | `f8e8cf43733a4dd0ff14801b65cc0947ac97dc8561c5fc0a3d27ddab4cb0466e`（＝ brief 凍結值） |
| frozen copy | `frozen-source.html`，`cmp` 逐 byte 相同 |

發布前後各驗一次，canonical 未漂移（發布後 `cmp` 再次 `BYTE_EQUAL_OK`、SHA 不變）。

本輪修正值在來源與服務端 raw 都在：凱基金段落含 `41.00` 與 `40.27`（raw 全檔 `41.00` ×3、`40.27` ×1；凱基金上下文各命中 1 次）。

## 2. 就地發布

| 項目 | 值 |
| --- | --- |
| Artifact id | `145917dc-6c65-412d-a76b-b6b77d9a988a` |
| long URL | `https://claude.ai/code/artifact/145917dc-6c65-412d-a76b-b6b77d9a988a` |
| short URL | `https://claude.ai/artifact/3WjbBEXSTA64UWSrJWL1Qm` |
| 發布前 | Version 96 / `1789939414-6108`（發布前 no-path read 實測確認） |
| 發布後 | **Version 96 / `1789939414-6108`** |
| label | `R123 native sync` |

`publish` 帶 `url`，就地更新同一個 Artifact；未建新 Artifact，未傳 `title` / `icon` / `contract` / `capabilities`，未動分享權限（讀回仍顯示 `no contract pin · no runtime capabilities declared`、private）。

## 3. 兩條入口讀回

兩個 lane 各自產生獨立的本機檔（lane A 走工具預設 `tool-results` 目錄、lane B 帶 `path` + 專屬 `out_dir`），再複製進本目錄。

| lane | 入口 | path 參數 | served_version | bytes | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| A | long URL | 無 | `1789939414-6108` | 2540224 | `1ac91484030fb7cb229d90cea69d4984953270ff3ab2536ea1a72d3eaed92674` |
| B | short URL | `index.html` | `1789939414-6108` | 2540224 | `1ac91484030fb7cb229d90cea69d4984953270ff3ab2536ea1a72d3eaed92674` |

保留檔：`readback-laneA-long-url.html`、`readback-laneB-short-url-path.html`。兩檔 `cmp` 逐 byte 相同。

## 4. wrapper 實測（不是從記憶宣稱）

在 raw bytes 裡搜 source buffer 的位置推出來的，不是抄上一輪：

- prefix = **355** bytes，`sha256 = e31337138497e60f14bd7cf04bac72f75eec8a64666fcbee2b21afb15bc08f02`
- suffix = **15** bytes，`sha256 = 75927c062dd5e067be29e56d121e356bfe76692a2ea6a640fa77db2320118b8e`
- delta = 370；2539854 + 370 = 2540224 ＝ 實測 raw 長度
- 去 wrapper 後 core：2539854 bytes、`f8e8cf43…0466e`，與 frozen source **逐 byte 相同**（兩 lane 皆是）
- source 在 raw 中**恰好出現一次**（第二次搜尋回 −1）

## 5. 正式 verifier ＋ mutation

用 `lib/native-receipt-evidence.mjs`（未修改）跑 R123 retained raw：

- baseline：PASS，`retained_raw_reverified = 2`、`all_recorded_body_reads_reverified = true`
- control（同一條呼叫路徑、不加 mutation）：PASS —— 先證明基準線是綠的，否則每一支 mutant 都會「看起來被殺」

三支 mutation 全部被殺，而且死因各不相同（可歸因，不是撞到同一道無關的檢查）：

| mutation | 錯誤訊息 |
| --- | --- |
| M1 raw 單 byte 反轉（lane A 中點） | `A: raw SHA/bytes mismatch` |
| M2 wrapper offset 漂移（prefix 355 → 354） | `wrapper/published length mismatch` |
| M3 來源漂移（source 中點單 byte 反轉） | `receipt source SHA mismatch` |

明細在 `lane-verify.json`。

verifier 吃的 manifest 是本輪 in-memory 的 R123 視角物件；**出貨的 `current-materials-manifest.json` 這一輪沒有被改**（仍指向 R122 / Version 96），這是 brief 的範圍界線，不是遺漏。

## 6. 未驗證 / 未觸碰

- **viewer 端渲染與互動沒有驗**：沒有開瀏覽器、沒有真裝置，本輪只證明「服務端送回來的 bytes 去掉固定 wrapper 後等於來源」。
- 課程來源、builder、VM、VM receipt、VM manifest、公開網址都沒動。
- 沒有 commit、沒有 push。

## 產出物

`native-receipt.json`、`readback.json`、`lane-verify.json`、`report.md`、
`readback-laneA-long-url.html`、`readback-laneB-short-url-path.html`、`frozen-source.html`
