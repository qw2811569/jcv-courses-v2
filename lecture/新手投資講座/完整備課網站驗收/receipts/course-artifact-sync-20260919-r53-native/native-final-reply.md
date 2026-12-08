# R53 原生 Artifact 同步 — 交付（Claude）

## 結論

同一個私人 Artifact 更新成功：**Version 59 → Version 60**，ID 未變、未建新 Artifact、分享設定未動。
四路讀回（長／短 × 帶 path／不帶 path）**原始 bytes 完全相同**，去掉 wrapper 之後**逐 byte 等於凍結來源**。

## 一、發布前

`Artifact read`（長網址、不帶 path）回：

> Artifact 145917dc-6c65-412d-a76b-b6b77d9a988a (version 1789814298-18df) — owned by you, **private** … 2.1MB total

存下的檔 2,241,665 bytes，正是 R51 的 raw 大小 —— 也就是發布前 Version 59 仍載著 R51 的內容。

來源在發布前當場重算：

```
2258234 bytes
fd062ac5d8f8a88f561e190b6149bdd2d216a48a11689e9583000bceb942d9eb
```

與 brief 宣告的 bytes／SHA256 相符，來源在本輪全程未變。

## 二、發布

`Artifact publish`，帶 `url`（長網址）＋ `file_path`（凍結來源），**沒有**傳 icon／title／label／contract／capabilities。工具輸出原文：

> Published …/奎叔完整備課-2026-09-15.html at https://claude.ai/artifact/3WjbBEXSTA64UWSrJWL1Qm (**Version 60**)

新版本 id `1789818401-a420`。結果訊息重申此 Artifact 仍是 private，分享只能從頁面 Share 選單改，本輪沒開那個選單。

## 三、四路讀回

| lane | raw bytes | raw sha256 | 去 wrapper sha256 | 等於來源 |
| --- | --- | --- | --- | --- |
| long + path=index.html | 2,258,604 | `0ac663f6…ed126` | `fd062ac5…2d9eb` | 是 |
| short + path=index.html | 2,258,604 | `0ac663f6…ed126` | `fd062ac5…2d9eb` | 是 |
| long + no-path | 2,258,604 | `0ac663f6…ed126` | `fd062ac5…2d9eb` | 是 |
| short + no-path | 2,258,604 | `0ac663f6…ed126` | `fd062ac5…2d9eb` | 是 |

四路都回報版本 `1789818401-a420`。

wrapper 是 **前 355 bytes ＋ 後 15 bytes，合計 370**；2,258,604 − 2,258,234 = 370，對得上。
來源整段在每一路各出現**恰好一次**（不是被截斷後拼回去的），wrapper 文字四路相同，也與 R51 那次逐字相同。

## 四、兩次 no-path 不是同一份快取（這是這輪最容易造假的一格）

no-path 讀回寫到的本機檔名只由 **artifact id ＋ version** 決定，所以長短兩路寫的是**同一個路徑**。要證明第二次真的重抓，只能用「刪掉再看它會不會回來」：

```
讀之前            PRESENT_BEFORE=no                （該檔名不存在）
long no-path 讀後  mtime 1789818422  2026-09-19T19:47:02+0800
複製到 lane-long-nopath/，然後刪除
刪除後            SHARED_DELETED_AND_ABSENT=yes    （目錄只剩 Version 59 的舊檔）
short no-path 讀後 SHARED_RECREATED=yes
                  mtime 1789818433  2026-09-19T19:47:13+0800
mtime 嚴格遞增，delta = 11 秒
```

檔案在被刪除之後又重新出現，所以第二次的 bytes 是重新抓下來寫進去的，不是沿用上一次留在磁碟上的那份。

## 五、誠實邊界

- 兩路 **path 讀**用不同 `out_dir`，是磁碟上兩個獨立檔案；兩路 **no-path 讀**是兩次獨立 fetch，但**先後寫同一個路徑**，不是同時存在的兩個檔。上面的刪除／重建證據就是用來補這個缺口的。
- 本輪**只驗 bytes，沒有看畫面**。沒有人在瀏覽器打開 Version 60，沒有投影機、沒有跨帳號 viewer、沒有真人彩排。渲染正確與否仍是外部驗證。
- `lane-verify.json` 裡的 `unwrapped_*` 欄位是我算出來的**衍生值**，不是原生原文；原生原文是四個 `lane-*/index.html`。Codex 後續逐 byte 核對請直接讀那四個檔與凍結來源，不要拿我的 JSON 當來源。
- 本輪內容範圍只有 R53 已完成教材上線。#24／#29 已在 `.tmp/course-content-r53/closure-review.md` 關閉，#6 字級由 Codex 修到 18px 下限（`visual.json` 實量、`deck-fits.log` 32 頁 × 5 桌面尺寸 PASS），我原本對 #6 漏斗的爭點已撤回。**沒有宣稱全課 10 分，也沒有宣稱真人彩排完成。**

## 六、本輪沒做的事

不 commit、不 push、不改任何來源檔（含 manifest 與入口頁）、不派子代理、不寫 VM、不碰 Podcast 或其他應用。

## 七、產物

```
.tmp/course-artifact-sync-20260919-r53/
├── lane-long-path/index.html      （原生 raw）
├── lane-short-path/index.html     （原生 raw）
├── lane-long-nopath/index.html    （原生 raw）
├── lane-short-nopath/index.html   （原生 raw）
├── lane-verify.json
├── native-receipt.json
├── native-final-reply.md          （本檔）
└── verify.mjs                     （產生 lane-verify.json 的腳本）
```

VM 複審在 `.tmp/course-r53-publish/vm-review.md`（裁決 GO，methodology live-ssh + static-diff）。
