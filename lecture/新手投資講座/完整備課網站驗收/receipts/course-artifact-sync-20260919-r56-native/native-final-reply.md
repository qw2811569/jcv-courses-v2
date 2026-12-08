# R56 · 同一私人 Artifact 原生同步 — 最終回覆（Claude）

**模型**：Opus 5（`claude-opus-5`），取自執行中的 session，不是抄 brief。
**日期**：2026-09-19
**結論**：**同步完成，四路原生回讀逐 byte 相符。**

---

## 1 · 發布

| 項 | 值 |
|---|---|
| Artifact id | `145917dc-6c65-412d-a76b-b6b77d9a988a`（**未變**） |
| 長網址 | `https://claude.ai/code/artifact/145917dc-6c65-412d-a76b-b6b77d9a988a` |
| 短網址 | `https://claude.ai/artifact/3WjbBEXSTA64UWSrJWL1Qm` |
| 版本 | Version 62 `1789823195-1c1d` → **Version 63 `1789825947-096d`** |
| 權限 | **private**，四路 header 都印 private；分享設定未動（本工具也改不了） |
| 新 artifact | **沒有建立** |

來源：`奎叔完整備課-2026-09-15.html`，**2,296,479 bytes**，sha256 `b9b5bc90eba9773dfd8c368506843bd55bbf39a06543c7d5e3f65371568dc92d`。與 `frozen-source.json` 宣告值逐欄相符。

同一組 bytes 也是：`renderer-review.md` 附錄 A 跑 10 支 mutant、量三個斷點字級的那一份，以及 VM replay 比對用的那一份。**驗過的檔與發布的檔是同一個**。

## 2 · 四路原生回讀

| 路 | 方式 | raw bytes | raw sha256 | prefix | suffix | 去 wrapper == 來源 |
|---|---|---:|---|---:|---:|---|
| A | 長網址 + `path=index.html` | 2,296,849 | `5d0a856171849b77…` | 355 | 15 | **是** |
| B | 短網址 + `path=index.html` | 2,296,849 | `5d0a856171849b77…` | 355 | 15 | **是** |
| C | 長網址 + 無 path | 2,296,849 | `5d0a856171849b77…` | 355 | 15 | **是** |
| D | 短網址 + 無 path（刪快取後重建） | 2,296,849 | `5d0a856171849b77…` | 355 | 15 | **是** |

**相異 raw sha256 數量：1。** 四路完全相同。

### 2-1 · wrapper 是推導出來的，不是假設的

每一路的 prefix／suffix 都是用 `raw.find(source)` **在該路自己的檔案裡定位來源 bytes** 得到的，不是套一個常數再去湊。四路各自算出 prefix = 355、suffix = 15，**四次獨立算出同一組數字**。

`raw_bytes − prefix − suffix == source_bytes` 在四路都成立（2,296,849 − 355 − 15 = 2,296,479）。

另一個獨立錨點：**發布之前**我先讀了 Version 62，在那一份上量到 prefix 355、tail `\n\n</body></html>` 15 bytes——**那是在 republish 之前量的，與這一輪的四路互為獨立校準**。V62 的 raw sha `b8cc511b3d2ba0d6…` 也與 R55 收據記載的 `short_path_index-raw.html` 相同。

### 2-2 · 兩次無 path 讀確實各自重新下載

無 path 讀的本機檔名只由 **artifact id + version** 決定，所以兩路會寫同一個檔。如果不處理，「四份獨立檔」會是假的。

| 事件 | mtime（epoch） |
|---|---|
| C（長網址，無 path）寫入 | `1789825970` |
| **刪除共用快取** | — |
| D（短網址，無 path）重建 | `1789825981` |

**晚 11 秒，檔案重新出現**——證明 D 是重新取得的，不是沿用 C 的那一份。

## 3 · 逐項驗證（`lane-verify.json`，8/8 PASS）

1. 來源與 frozen 宣告相符 — PASS
2. 四路 raw bytes 完全相同（1 個相異 sha） — PASS
3. 四路 raw 都含來源 bytes 逐字不變（4/4） — PASS
4. 去 wrapper 後與來源逐 byte 相等 — PASS
5. wrapper 四路一致（prefix 單一值、suffix 單一值） — PASS
6. 同一 artifact id、未建新 artifact — PASS
7. 仍為 private、分享未改 — PASS
8. 兩路無 path 真的各自重下載（mtime 晚於刪除） — PASS

## 4 · 這一輪的收據檔

| 檔 | 內容 |
|---|---|
| `native-receipt.json` | 版本前後、來源、wrapper 推導、四路明細、快取重建證據 |
| `lane-verify.json` | 上面 8 條檢查的 expected／actual／pass |
| `lane-bytes.json` | 四路的 raw／prefix／suffix／unwrapped 位元組與加總驗算 |
| `long_path_index-raw.html` · `short_path_index-raw.html` · `long_nopath-raw.html` · `short_nopath-raw.html` | 四路原始回讀 |
| `native-final-reply.md` | 本檔 |

**本輪不寫 `-body.html`**（R54 schema 有，這輪依指示省略）：去 wrapper 的比對在記憶體內完成，四份 body 副本會多佔 9 MB 而不增加任何證據——sha 已記在 `lane-bytes.json` 與 `native-receipt.json`。

## 5 · 過程中的真實事故（照實記，不美化）

第一次寫 lane D 的 raw 檔時本機 **ENOSPC**，`cp` 中途斷掉，留下一個 **1,048,576 bytes 的截斷檔**。

處置：**沒有把它當成 lane D 的收據**，刪掉、等空間回收後重做，重做後 2,296,849 bytes、sha 與其他三路相同。這段記在 `native-receipt.json` 的 `incident` 欄，因為「收據目錄裡曾經有一個看起來像 lane 檔的壞檔」本身就是下一輪該知道的事。

## 6 · 我沒有驗的（別當成已驗）

1. **沒有跨帳號 viewer**：只證明我這個擁有者讀得到，沒有證明別的帳號開得起來。
2. **沒有 iPhone Safari 真機**，沒有真投影機。
3. **沒有目視整頁**：本輪的相等性是 byte 級的；渲染層的目視在 `renderer-review.md` 附錄 A，而且只涵蓋 `#valuation-diagrams` 那一段與三個斷點的字級量測，不是整頁 32 段。
4. **沒有改分享設定**，也沒有能力改。
5. **VM 那一側不在本檔範圍**：VM 的 GO 與三層證據在 `vm-review.md`。使用者已說明 5 個未改動的 service 仍在補 readback，**本檔不宣稱 12/12**。
