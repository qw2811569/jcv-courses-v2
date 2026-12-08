正式程式封包已完整備份到私人 Release，可取回同 SHA256 的原包；但是整台服務仍缺兩個外部 reader 工具原件，尚不能宣稱可完整重建。你目前不用操作機器；本任務完成審查後從任務卡驗收即可。

manifest 是逐檔記錄路徑、大小與內容雜湊的清單。本次將原始 bytes 原樣存入 [candidate-manifest.json](evidence/2026-10-30-r031-c1-full/candidate-manifest.json)，並與既有 [正式 program 收據](evidence/2026-10-30-r031-c1-full/native-program.json) 放在一起；沒有重新排版或重新打包。

## 封包與 GitHub 備份

[私人 Release：IMAP 正式封包 2026-10-30（v3.5.1 R031-C1）](https://github.com/qw2811569/jcv-courses/releases/tag/imap-prod-bundle-20261030)，附件 `pipeline-code-r2.tar`，21,288,960 bytes。上傳前確認 repo 為 `PRIVATE`；上傳後另行下載，大小與 SHA256 全部相同。Release tag 指向原來源提交，且未設為 latest。

| 項目 | 值 |
| --- | --- |
| 原件位置 | `/home/chenkuichen/.local/share/jcv-imap-v351-20261029/pipeline-code-r2.tar`；同目錄 `pipeline-code.tar` 也是同 SHA 副本 |
| Bundle SHA256 | `7ac2b61667b36be241ae4e14e2e7503c12a8d74a496e106fbc8cb236a5365291` |
| Manifest SHA256，複製前後及包內皆相同 | `dd9852f1713cc4f44499971af98c3a7e0fd3b74e303829bb2c12cc083a033a78` |
| 原始 manifest | `/home/chenkuichen/.local/share/jcv-imap-r031-20261029/continue1/candidate-manifest.json`；259,658 bytes／1,366 筆 |
| 來源 commit | `7322426749e678205681b244a00ddad599c0d286` |
| fetch 後的預設分支 | `origin/migration/standalone-20261007` → `17fc4e2422dbcce5311ed47f0865c3e7f8bfd5a0`；來源是其祖先 |

包內 1,366 筆全部重新計算大小與 SHA256，與 manifest 相同。tar 另含 manifest 本體及兩個 `node_modules/.bin/` symlink（指向另一檔案的捷徑），總共 1,367 個一般檔與兩個捷徑，沒有重複名稱；權限、owner、時間及連結目標另存 [tar-inventory.json](evidence/2026-11-12-prod-bundle-backup/tar-inventory.json)。保留原 tar 已避開重新封裝是否能產生相同 bytes 的問題，但未做乾淨 VM 的安裝／執行演練。

## 逐檔核對

| 類別 | 筆數與分母 | 結果 |
| --- | --- | --- |
| 相同 | 102／1,366 | 映射後預設分支的內容雜湊相同 |
| 預設分支較新且可追溯 | 7／1,366 | 正式版本都直接符合來源 commit；後續內容及修改 commit 可追溯 |
| 預設分支缺檔 | 2／1,366 | 封裝產生的 runtime `package.json`、`package-lock.json` 沒有獨立 tracked 副本；不是自寫程式缺檔，原始 bytes 已在 Release |
| 只在預設分支有 | 8,263／預設分支 8,372 個 tracked blobs | 整個 repo 扣掉 109 個映射目的路徑；含其他課程、測試、收據及 archive，不代表部署應包含它們 |
| node_modules 依賴，獨立分類 | 1,255／1,366 | 不算自寫程式缺檔；全部與原 tar 直接核對，原依賴 bytes 已隨 Release 保存 |

前三列加依賴共 1,366 筆；第四列是反方向的差集，不能加進封包筆數。JC-19 的「只在預設分支有 13 檔」是來源樹比較，本次 8,263 筆以全 repo 為母體，兩者分母不同。

封裝路徑到 repo 路徑的映射如下；`<O1>/` 代表 `migration/industry-map/o1-production-20261009/`。映射後才算分類，沒有將封裝路徑直接當成 repo 缺檔。

| 封包路徑 | Repo 路徑／處理方式 |
| --- | --- |
| `lecture/…`、`docs/…`、`frozen-inputs/…` | 同一路徑，逐筆原樣比對 |
| `first-release.mjs` | `<O1>/first-release.mjs` |
| `ops/jcv-imap.service` | `<O1>/jcv-imap.service` |
| `ops/jcv-imap-watchdog.service` | `<O1>/jcv-imap-watchdog.service` |
| `ops/jcv-imap-watchdog.timer` | `<O1>/jcv-imap-watchdog.timer` |
| `ops/jcv-imap.timer` | `scripts/imap/units/jcv-imap.timer` |
| `ops/nginx-location.conf.template` | `<O1>/nginx-location.conf.template` |
| `ops/run-production.sh` | `<O1>/run-production.sh` |
| `source-metadata/package.json`、`source-metadata/package-lock.json` | Repo root 同名檔；這是來源設定的原樣副本 |
| Root `package.json`、`package-lock.json` | runtime 專用生成檔，沒有精確對應 tracked 檔；不與 repo root 強行比成「較新」 |
| `node_modules/…` | 外部依賴，獨立分類 |

全部 1,366 筆兩側雜湊、路徑映射與修改來源在 [manifest-comparison.csv](evidence/2026-11-12-prod-bundle-backup/manifest-comparison.csv)；反向差集在 [default-only.csv](evidence/2026-11-12-prod-bundle-backup/default-only.csv)。七項較新的檔案為 `finmind-credential.mjs`、`publish.mjs`、`run-live.mjs`、`page-v3-client.js`、`owner-rulings.jsonl`、`2026-10-09-page-v3-claude-review.md`、`source-metadata/package.json`；本次沒有改寫它們。

JC-19 的 95 筆第一方產業地圖推論全部改為直接驗證：95／95 原推論雜湊符合原始 manifest，也符合 tar 實際內容；相對預設分支為 90 相同、5 較新、0 缺檔，沒有不符。逐筆保留原推論值與本次實證：[jc19-direct.json](evidence/2026-11-12-prod-bundle-backup/jc19-direct.json)。

## 封包之外的 reader

reader 是受限制的正式機讀取工具，並不在這個程式 tar 裡。本次依 JC-19「封包之外的正式工具」表及 program 收據找原件，兩個仍未找到，所以沒有新增替代程式或把近似檔冒充原件。

| 工具 | 正式收據 SHA256 | 結果 |
| --- | --- | --- |
| `imap-reader-command` | `ebd4083dbc9cb186bbe3cfa16a27f12d46d7a1f70ef4460ba4340c4b00f97929` | 搜尋範圍內未找到同 SHA 原件 |
| `imap-reader-gate.py` | `4bbd543e5818944b65a75c49644ed4111ef821bb0a0438e5b6ba568db8b3edba` | 搜尋範圍內未找到同 SHA 原件；既有文件指向歷史 W3 `docs/imap/ops/`，未讀取其他 repo |

搜尋先查 `jcv-imap-r031-20261029`，再查 `~/.local/share/jcv-imap*`：比對 1,094 個來源檔並查看 75 個 tar 的同名 reader 成員，皆無命中；P4 `git log --all` 只有 reader service 設定，另從全部可達歷史物件中雜湊 1,334 個程式 blobs（含無副檔名 IMAP 工具），也無同 SHA 原件。排除 credential 形狀檔名、`node_modules` 與 symlink，未讀金鑰。詳見 [本機搜尋](evidence/2026-11-12-prod-bundle-backup/reader-expanded-search.json)、[Git 歷史搜尋](evidence/2026-11-12-prod-bundle-backup/reader-git-history.json)。這是限定範圍的未找到，不宣稱所有機器都不存在。

## 掃描、驗證與界線

整份 manifest、所有新增入庫檔及 tar 全部 1,367 個一般檔都做秘密掃描，包含 token／key／password literal、常見 provider token、JWT、PRIVATE KEY、URL 帳密、密碼 hash 與 htpasswd／credential 形狀檔名。原始掃描有 5 處字樣候選：兩處 URI 測試資料、一處模擬登入回覆、兩處語法上色名稱；核對來源後皆非實際秘密，沒有刪除原掃描結果或放寬規則。[原始候選](evidence/2026-11-12-prod-bundle-backup/bundle-secret-scan.json)與[逐項判定](evidence/2026-11-12-prod-bundle-backup/bundle-scan-disposition.json)都保留；掃描不能數學保證所有秘密都不存在。

`npm test`：64 pass／0 fail；`npm run check:frozen`：105 檔 PASS。本次只增加清單與核對文件；沒有變更程式行為，沒有 SSH、正式／測試機操作、真實行情呼叫或部署，也未改 archive、規則、workflow、裁示檔。

尚未證明：兩個外部 reader 的原始 bytes、完整正式機環境與資料復原、乾淨 VM 安裝執行、今天正式機仍為同版。封包搜尋只讀本機指定位置；四個 P1 暫存子目錄無權限（含別名共八個錯誤），但已在可讀位置找到指定 SHA 的原包，沒有為此改權限。

最小重驗指令：

```sh
git fetch origin migration/standalone-20261007
sha256sum docs/specs/imap/reviews/evidence/2026-10-30-r031-c1-full/candidate-manifest.json
gh repo view qw2811569/jcv-courses --json visibility
gh release download imap-prod-bundle-20261030 --repo qw2811569/jcv-courses --pattern pipeline-code-r2.tar --dir <空目錄>
sha256sum <空目錄>/pipeline-code-r2.tar
npm test
npm run check:frozen
```

完整核對摘要、複製前後收據、Release 下載讀回及 tar 清單皆在 [本次 evidence 目錄](evidence/2026-11-12-prod-bundle-backup/)。
