# IMAP v3.1 正式部署

日期：2026-10-10(Sat)。結果：**PASS_NEW_VERSION_RETAINED_ONLINE**。本人「ok 部署」與本次 O1 工單授權；只部署精確 program bundle。

- 最終 release `20261010-0123-d9c3a520`，full、normal/OK，行情日 2026-10-08(Thu)。候選 commit `2a9c0c8297b1bf55c3016a442db64918d0e31718`。
- tar SHA256 `771b2c47960f24f4656f22bea363fb8a5223b1dc61007313b986c0e4fe2f183f`；manifest `fe8a2684448f190e291e4e2e11acbd6397b5ef835842e99f864bd4b313d30be5`。未重打包，專用 deploy key 安裝。
- 與窗口前 live `20261009-2240-c3ff3c51` 比對，首次及最終 packet 都只差 `releaseId`、`baselineRef.releaseId`。指定文案、六圖 ID、無 lieflat、五項 release 資產 bytes/SHA 全 PASS。
- 正式 current bytes 的 loopback browser：1280／390／375，外部請求 0、page errors 0、字型可載、六圖 IDs 存在、無橫向溢出。這不是登入後 nginx HTTP/browser 驗收。
- nginx SHA `ceb45916b14f312676b23416e3d86ce9e93c4408d73057e86c93d041458b1d2e`；timer SHA `ceec572ab407036bf6353b01539dab03f9b0f5e985e1e239a650641f711b5a87`：前後不變，八時段 enabled/active；窗口避開週六 10:00，timer 沒有停止或修改。
- 下次觸發 2026-10-10(Sat) 10:00 Asia/Taipei；下個早版 2026-10-12(Mon) 15:10 Asia/Taipei。試跑仍至 2026-10-15(Thu)。
- 未登入頁面／字型 401；課程／Bridge／P1 200、Podcast 401。reader latest／packet／release／status 四項讀回與 native 相符。
- rollback 真實 CLI 往返 2.145／2.000 秒，演練後正常重發。兩次 full run 各 FinMind 0 實際呼叫、23 cache hits。使用既有 cache，不宣稱新行情雙證。
- 判斷包、rubric、engine、schema、selector、root adapters、service、watchdog 不變。額外預檢 25 項：24 bytes 一致，裁示紀錄只追加已核准頁面選圖 IMAP-R013，R001–R012 bytes 保留；原 allowlist-added native counter 名稱指 checked entries，實際分類見 receipt.scopeVerification。
- root 0700 backup `/opt/jcv-imap/backups/v31-window-20261010T011959/`，保存原 allowlist、program/payload pointers 與 bytes、selector、status 和 native receipts。只加入唯一批准 SHA，未改 nginx、timer、頁面帳密、其他服務；未建立臨時 Basic Auth、未讀 `/etc/*.env`。
- 單一 root SSH 窗口已關閉；bootstrap project/native absent、新登入拒絕、本機短效 keys 刪除；專用部署／讀取鑰匙保留。
- `df -h /`：49G／32G used／17G available／66%。GitHub hooks 0，推送 private 分支、不開 PR。

完整證據：[receipt.json](receipt.json)、[native-final.json](native-final.json)、[browser-native-loopback.json](browser-native-loopback.json)。共用環境 revision 5 check PASS；無共用 VM/project/account 等 facts 變更，無須 refresh state。圖譜未涵蓋此批部署腳本／IMAP 來源，已依 coverage 補讀來源，未主張圖譜完整。

未完：2026-10-12(Mon) 真早版／同日 full 對帳、官方上架量測與外部通知送達，另案驗收。
