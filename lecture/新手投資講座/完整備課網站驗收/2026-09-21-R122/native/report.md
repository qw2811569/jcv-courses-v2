# R122 · Claude 原生 Artifact 發布與讀回（第二位整合審查者）

- 日期：2026-09-21
- 模型：claude-opus-5
- 工具：Claude 原生 Artifact 工具（`publish` / `read`），**非** VM、**非** Claude Docs
- 結論：**PASS**。已更新同一個 Artifact 至 Version 95，入口未變；兩個入口讀回後去除 wrapper，與本機來源逐 byte 相同。

## 1. 來源

| 項目 | 值 |
| --- | --- |
| 路徑 | `docs/self-media/lecture/新手投資講座/奎叔完整備課-2026-09-15.html` |
| bytes | 2,539,798 |
| SHA-256 | `498ba7068d8951aec853d439cb3f9c89397d7f1dc15f7819705cd092b3f29794` |

實測值與 brief 給的 bytes／SHA 相符，不是照抄 brief。

## 2. 發布前審查（本機最新版本）

發布前對來源做可發布性檢查，**沒有改動任何教材**：

| 檢查 | 結果 |
| --- | --- |
| `figure-pending` 佔位圖仍在 body | 0（2 筆命中全在 `<style>` 裡，只是 CSS 規則） |
| `.figure-slot` 佔位元素 | 0 |
| `<figure>` / `<img>` 數量 | 24 / 24，一一對應 |
| 24 張 `data:` 內嵌圖真的解碼 | 24/24 具 JPEG（`FF D8 FF`）或 PNG 魔術位元組，沒有假 bytes |
| 區塊標籤開闔（div/section/article/table/figure） | 430 / 430 平衡 |
| `待補` 30 筆 | 全是正文用語（「本輪未建同窗模型，標待補」），有上下文解釋，不是未填的空格 |
| `XXX` 6 筆 | 全在 base64 影像酬載裡的字元序列，非標記 |

判定：內容可發布。

## 3. 發布

- 既有入口：`https://claude.ai/code/artifact/145917dc-6c65-412d-a76b-b6b77d9a988a`
  （短碼 `https://claude.ai/artifact/3WjbBEXSTA64UWSrJWL1Qm` 為同一個 Artifact）
- 發布前先 `read` 該 Artifact（拿到 Version 94 / `1789883290-ce5b`），確認 live 內容落後來源：
  live 去 wrapper 後 2,539,185 bytes、SHA `751173…`，與來源不同 → 確實需要同步。
- 以 `url` 就地更新，**未帶** `icon` / `title` / `contract` / `capabilities`，所以圖示、標題、runtime 設定沿用原值，入口不變。
- 發布結果：**Version 95**、`version_id = 1789935762-e749`。

## 4. 讀回與逐 byte 比對

兩個入口各讀一次，各自落到**不同的本機檔**（純讀的檔名只由 id+version 決定，同一版讀兩次會蓋掉同一個檔，所以 lane B 走 `path` + `out_dir` 取得獨立檔案）：

| lane | 入口 | 服務版本 | 保留檔 | wrapped bytes | wrapped SHA-256 |
| --- | --- | --- | --- | --- | --- |
| A | 長網址 `/code/artifact/<uuid>`，不帶 `path` | `1789935762-e749` | `readback-laneA-long-url.html` | 2,540,168 | `22e6a1b5ea06a2d596cab44e44a83361210d5f92f44d603422613103d29c1897` |
| B | 短網址 `/artifact/<code>` + `path=index.html` | `1789935762-e749` | `readback-laneB-short-url-path.html` | 2,540,168 | `22e6a1b5ea06a2d596cab44e44a83361210d5f92f44d603422613103d29c1897` |

Wrapper 是從 raw bytes **量出來的**，不是從記憶宣告：

- prefix 355 bytes（平台外殼 `<!doctype html>…<body>\n`），suffix 15 bytes（`\n</body></html>`），合計 370。
- 2,539,798 + 370 = 2,540,168 ✔
- 去除 wrapper 後 core 2,539,798 bytes、SHA `498ba7…`，`Buffer.equals(來源)` 為 **true**。
- 來源完整內容在 raw 裡**恰好出現 1 次**（防「內容被複製兩份仍湊出長度」）。
- lane A 與 lane B 的 raw bytes 完全相同。

## 5. 收據有牙（不是自己宣稱 PASS）

`native-receipt.json` 依 `lib/native-receipt-evidence.mjs` 的 modern schema 寫成，並實際餵給**正式的 verifier** `readNativeReceiptEvidence()` 跑過：

- 基準線：`content_equal=true`、`executed_body_reads=2`、`retained_raw_reverified=2`、`all_recorded_body_reads_reverified=true`
- 變異測試（改完都還原，還原後重跑仍綠）：

| 變異 | 結果 |
| --- | --- |
| 竄改 lane A 保留 raw 的 1 個 byte | KILLED — `A: raw SHA/bytes mismatch` |
| 收據謊報 wrapper 為 prefix 354 / suffix 16（總和不變） | KILLED — `A: wrapper offsets mismatch` |
| 來源漂移 1 byte | KILLED — `receipt source SHA mismatch` |

3/3 被殺，所以這份收據不是裝飾。

## 6. 誠實邊界 — 沒驗到的、沒做的

1. **沒驗 viewer 端渲染**：只證明伺服端回的 bytes 等於來源，沒有真的用眼睛看畫面、沒有量版面、沒有點互動。
2. **沒有更新 `current-materials-manifest.json`**（刻意）。brief 只授權寫入 `2026-09-21-R122/native/`，而 manifest 是共用帳本、本輪還有另一位審查者在跑，兩邊同時改會撞。後果要講清楚：
   - manifest 的 `private_artifact` 仍指向 **R88 / Version 94 / `1789883290-ce5b`**，`native_receipt` 仍指向 R88 的收據。
   - 因此 **`check-native-receipt-evidence.mjs` 目前仍是紅的**，錯誤訊息 `manifest current_source_sha256 mismatch`。
   - 這個紅**在我動手之前就已經是紅的**（我先跑過基準線，EXIT=1、同一個錯誤訊息），原因是 manifest 自己標 `sync_status: SOURCE_AHEAD_OF_PUBLISHED`。我的發布讓「線上落後」這件事實際上不成立了，但 manifest 沒被更新，所以那個 gate 還讀不到。
   - **本輪收據還沒有任何 consumer 在讀**：要接電，需要有人把 manifest 的 `version` / `version_id` / `published_*` / `native_receipt` 換成上面 §4 的值。我沒有自己做，這是待辦，不是已完成。
3. **沒有跑 `run-all-checks.mjs`**：它第一步就是 `build-course-materials.mjs`，會重建教材檔案，違反「不要改正式教材」。所以 §2 的檢查是對來源檔本身的唯讀檢查，不等於全套教材 gate 通過。
4. **工具可用**：Artifact 工具存在且發布、讀回都成功，**沒有** `BLOCKED_TOOL_UNAVAILABLE` 的情況。

## 7. 產出物

```
完整備課網站驗收/2026-09-21-R122/native/
├── native-receipt.json                  # modern schema，已過正式 verifier + 3 支 mutation
├── readback.json                        # 兩 lane 的 wrapped/core bytes、SHA、wrapper 原文
├── report.md                            # 本檔
├── readback-laneA-long-url.html         # lane A 保留 raw（2,540,168 bytes）
└── readback-laneB-short-url-path.html   # lane B 保留 raw（2,540,168 bytes）
```
