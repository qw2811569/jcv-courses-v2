# v3.5 r1 helper 前置修復候選（尚未授權、未執行）

依候選 `docs/specs/imap/2026-10-22-v35-staging-acceptance-plan.md` 開機前 closure 第4項：helper 不符時「需另案核准精確安裝／備份／回復步驟，否則 STOP，不進 E2E」。本輪停在此 gate；本文件供後續單獨核准，不把第六輪歷史操作當作本輪授權。

只准目標 jcv-staging / jcv-code-dev-20261005 / asia-east1-b / instance 3948745368206475401。正式不操作；維持現有 SSH operator、P3路由/htpasswd、P2、timer與flock inode。

精確來源：PR23 `6d09874ca91a5fb326236d14dd1997f5e2ae9dfe:scripts/imap/staging-admin.py`，SHA256 `434d6a5f496792bdabb66531e42ac89f07f36453434a6de5c9e44dd351f604e7`。
目標 `/opt/jcv-imap-staging/bin/staging-admin.py`；本輪原件 SHA256 `9b8e4e246d7a58891d04a8ed81aa991c90edc8b664f10153fd8753e6d6264b58`。

1. 確認新窗口、即時GCP身分/IAM/配額、非秘密shared同步、guest +10h保險、spend；先讀實際helper SHA。若不是上述原件SHA，拒絕套用本計畫並重新比較，不覆寫他人修正。
2. 使用既有第六輪 `admin-adapter.py` 的 hash-CAS/metadata guard/同目錄atomic replace方法；本輪必另取不覆寫的唯一backup目錄，先xb備份原bytes及uid/gid/mode與SHA。只替換這一檔，不改unit/nginx/auth/adapter/鎖。
3. 安裝前後均核staging metadata、root身分及舊/新SHA；讀回新helper bytes/SHA，驗prepare-current-full的正負控。保留27項既有root介面測試及current setup/deadline guards，兩輪E2E前準備相同clock與saved full，不重播full取代prepare。
4. 正常收尾先drain本任務writer，沿已核准program/payload/tools回復順序還原，最後helper CAS新SHA→本輪backup原SHA；若遇第三方漂移則停止覆寫並保存負收據。原uid/gid/mode與bytes逐一讀回，P2/nginx/htpasswd/timers/flock保全。最後native stop、spend、refresh/check。
5. 續跑前還要完成整個closure checklist：現行正式14e42f49與v3.4 exact rollback tar/import/state相容性、S3獨立發布包/安裝回復閉包（測試supplement不代替）、全部fixtures與full→early動態鏈。既有monitor daily20/cap40與獨立部署包兩項STOP仍保留；不改runtime解除。

本輪未執行helper安裝/回復、候選部署、E2E或穩定版專項。下一窗口用新attempt目錄，保留本輪STOP/原封包；不覆寫本輪主控或tar。
