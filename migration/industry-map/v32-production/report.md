# IMAP v3.2 O1 正式部署

日期：2026-10-11(Sun)。結果：**PASS_NEW_VERSION_RETAINED_ONLINE**。

- 最終 release `20261011-1051-1a8d291e`，full／normal／OK；行情日 2026-10-08(Thu)。本人已授權三方驗收後正式部署，重登後 live metadata、SSH／sudo 前檢通過。
- 候選 `feat/imap-v32` @ `a425085388323e2f510a109d9715140aaa2bb607`；tar `fee08f273dc6f747af8d958e34482b6d32822f777639128c491575dfbf6de965`；manifest `3083a57ff338757f6c67f5da9831286c9980274366914428e01d9460c371be7f`。原 tar 未重打。相對正式 v3.1 完整 manifest 僅五個 renderer 檔變動，research／engine／schema／selector 不變。Claude 最終審查 SHA `9a434e437d29ffa53c29ecf2a10dedcbc624f2949373f5c09d72cb6ab2466adb`。
- 窗口前 live `20261010-1000-68bc4e7d`；首次發布與最終 packet 只差 `releaseId`、`baselineRef.releaseId`。最終 HTML SHA `2f2122c2c3a41e4333a154eb816491963e8ba77b4436594f598c2925b7f7f699`；packet SHA `9735900f69b4bc795d8b655082bb7606c2bcc8fec9778fafdc776534e953a464`。
- 已測 staging 原件 release `20261009-1808-68032391`、HTML SHA `dd04f853d091d646e23785bd48a0d0e49aeaded729802cbc84329fc1096d56e0`。相同 renderer／資料；HTML 差異只有頁尾 releaseId、CONFIG.releaseId，以及 packet SHA 前 12 字元（由 packet 的兩個 ID 衍生）。正規化後 bytes 相同；stocks／字型／OFL bytes 完全相同。詳見 [對照](staging-production-byte-comparison.json)。
- 指定文案、六圖 ID、「重播」、無 lieflat、完整 release 檔 SHA／bytes 全過。正式 native 原件下載後在開發機 loopback 瀏覽器驗 1280／390／375：外部請求 0、page errors 0、失敗請求 0、無橫向溢出，字型可載；**此為 native bytes browser，未宣稱已登入正式 nginx 瀏覽器**。未讀／改／建立 Basic Auth。
- nginx snippet SHA `ceb45916b14f312676b23416e3d86ce9e93c4408d73057e86c93d041458b1d2e`、timer SHA `ceec572ab407036bf6353b01539dab03f9b0f5e985e1e239a650641f711b5a87`，與窗口前完全相同；全 nginx config、root adapters、service／watchdog SHA 均一致。timer 全程 enabled／active、不停改，八時段保留；下次 2026-10-12(Mon) 15:10 Asia/Taipei，試跑截止 2026-10-15(Thu) 未延長。
- 原部署器星期日 18:30 前的 scheduled service 回 `NO_EARLY_SESSION`：成功安裝程式而未換頁面。依本工單的全市場 cache 發布授權，改以同一已批准 runLive module、實際 runDate 2026-10-11(Sun)、evaluationDate 2026-10-08(Thu)、scheduled=false 執行發布；fetchImpl 封鎖 cache 缺口的所有網路請求。未修改 service／timer／adapter。兩次 full 各 FinMind 實際 0 呼叫、23 cache hits；安裝時 skip 亦 0。這是既有已驗資料重播，沒有重新取得行情或冒稱本輪新市場雙證。
- IMAP／current／字型／OFL 未登入 401；課程 200、Bridge `127.0.0.1:9527/api/health` 200、P1 `127.0.0.1:3000/healthz` 200、Podcast 401。初次猜測 health port／path 的無 listener／404 probe 不採認為服務失敗；已從 native listeners／nginx 路由與 repo 文件修正，再驗實際 endpoints，未變更其他服務。
- 專用部署鑰匙 rollback 回窗口前 release 1.700 秒，再回新版 1.382 秒；演練後 cache 重發為最終 normal／OK。專用 reader 鑰匙 latest／packet／release／status 各一次讀回，release ID 與 packet SHA 一致。
- root 0700 備份 `/opt/jcv-imap/backups/v32-window-20261011T104629`；原 allowlist、program／payload pointers、selector、原 packet／release／status／HTML、latest 與 final native 收據都保留。只新增唯一 exact tar SHA；失敗完整回復流程沿用 v3.1：取得 deployment／run／site locks，回原 allowlist／program，驗原 release manifest 後以相對 `releases/<ID>` 恢復 payload 與原 status，不刪 raw／releases／pending。
- 單一 root SSH control window 已關閉；臨時 SSH bootstrap project/native absent、新連線拒絕，本機生成的 key 已刪；專用 deploy／reader 與 pinned host 保留。不是臨時頁面帳密。磁碟 49G／33G used／16G available／68%。
- 共用頁用 native composite receipt refresh 為 revision 10，check PASS；VM／IAM／billing／staging／CI 原快照與時間沒有重新冒稱驗證。正式 native 證據在 `/home/chenkuichen/.config/jcv-development/evidence/imap-v32-production-acceptance.json` 的 `imapProduction`；既有 renderer 尚無 production 欄位，其 staging「正式未操作」句為 2026-10-10(Sat) 該次測試的歷史範圍。沒有為本工單修改共用 launcher／renderer。
- 私有 repo，push 前 hooks 0；只提交本 worktree 正式收據與發布清單，不開 PR。圖譜 scripts coverage excluded，部署腳本採直接 source 讀取；本輪沒有重跑已完成的 540 組矩陣。

後續獨立驗收：2026-10-12(Mon) 第一個真早版及同日 full 對帳，官方首次上架量測／外部通知送達；本次部署交付已完成。
