# JC-11：v3.5.1 整合來源與驗收界線

v3.5.1 已用一般合併收回任務分支，保留正式來源與段 2 的歷史；這次交付是程式整合候選。本人目前不用操作正式機，專用 CI 完成後仍由本人驗收合併。

## 來源與語意核對

- 起點：段 2 `862dcb000b17d29cec68e1e99e13d7418c63674c`，PR 先指向 `task/10-imap-2-v3-5-23-8`。段 1、段 2 合併後由 Assistant 改 base。
- `git fetch origin` 後核對 `feat/imap-v351`：`7322426749e678205681b244a00ddad599c0d286`（PR #31）。以 `git merge --no-ff 7322426` 合入，沒有文字衝突；未另合 #29／#30。
- 來源增量共 23 檔；最初合併結果的各檔 blob（Git 保存的檔案內容）與 mode 均等於 #31，沒有自動合成出另一套產品行為。後續整合修改包括本紀錄、P4 CI 接線，以及下節 GitHub 審查指出的隔離入口退出碼修正與測試。
- TPEx 漲跌解析接受單一正號，重複符號、非法數字與非正參考價維持拒絕。
- 延後公司資料補入時，重開當時選用的 admission（官方資料准入收據）與 CAS（按內容雜湊保存的原始檔），驗證基準、來源與當日行情；不把舊掛牌日改成新上市豁免。
- publisher 與 monitor 共用每日 40 次常數；monitor reader、獨立封包、權限檢查工具與 disabled 預設照 #31 保留。

## 保全

- JC-5 四檔相對起點 diff 為空：`finmind-credential.mjs`、`install-development-timers.sh`、`development-timers.test.mjs`、`live.test.mjs`。未設 `IMAP_FINMIND_ENV_FILE` 仍拒絕；installer 保留 P4 專用預設路徑、特殊字元 escaping 與控制字元拒絕。
- `owner-rulings.jsonl` 整檔 bytes 不變，含段 1／段 2 的 R001–R026 收據，沒有回寫舊行或追加裁示。
- `CLAUDE.md`、`AGENTS.md`、研究判斷／權重與 `industry-map/archive/` 無差異。
- #23 的 `4ed1226`／`d91b4f8` 均保留祖先歷史；兩筆提交涉及的 25 項路徑核對（含共同報告）相對段 2 bytes 不變。較早報告的舊版本仍由原 commit 保存。

## 檢查入口

依序在本 worktree 跑 `npm test`、`npm run test:imap`、`npm run check:frozen`，再跑三份 monitor Node 測試與 `python3 scripts/imap/monitor-package.test.py`。實跑結果、當次 head、命令輸出、保全雜湊與逐條秘密掃描說明放在 JC-11 Proof，不把測試 log 納入 commit。

`monitor-permissions.test.py` 在 #31 與整合樹均不存在。實際離線權限正反例位於 `monitor-package.test.py::test_privilege_contract_positive_and_each_negative`，透過匯入 `monitor-permissions.py` 測試 facts；這不等於真專用身分與權限驗收。

P4 CI 增加這次疊層 base 的 PR 觸發條件，保留段 2 的 15 分鐘 IMAP 預算與 S3 monitor 測試，追加 reader 與 Python package／permission controls。runner 選擇不變，不啟動 hosted runner。原 `imap-market-migration.yml` 的 #31 增量保留；目前任務由 P4 CI 負責接線。

## GitHub 審查補修：通知未確認的退出碼

GitHub 對 `bcdba8b` 指出：`productionMonitor()` 回傳 `notificationPending: true` 時不一定拋例外；舊命令列入口會以退出碼 2 告知呼叫端失敗，新的 `run-monitor-isolated.mjs` 卻仍以 0 結束。這會讓呼叫它的 systemd 把尚未確認的通知記成執行成功。

修正只在輸出原有 JSON 後恢復 `notificationPending` 對應的退出碼 2，不改旗標、安全錯誤文字、例外退出碼 1 或通知重送規則。新增測試沿用既有 `monitor-reader.test.mjs` 接線：真正啟動隔離 CLI 子程序，以測試專用 import hook 將 state 與 fake I/O 限制在暫存目錄，執行原 `productionMonitor()`、持久 outbox 與 sender timeout，不直接偽造回傳報告或待確認旗標。

相同四個測試在修正前為 3 fail／1 pass：reader 不可用、sender 錯誤／逾時都已回報待確認，卻以 0 結束；fake sender 確認接收的對照維持 0。修正後的實跑結果另見 Proof。這只證 CLI 程序的退出碼與離線資料流程，不是正式 systemd、P3 sender 或通知實收驗收。

原一輪 Claude 審查只對 `bcdba8b` 有效；本次修正的新 head 必須另取得同 head Claude 審查，不把原審查或 GitHub 的同模型自動審查視為跨模型簽字。額度用完時交 Assistant 加開，不能自行增加審查輪數或重用舊收據。

## 尚未證明

- **CI 等專用 runner**：同 head 的專用 CI 結果尚未取得，本機測試不能代替。
- 新整合 head 的 Claude 跨模型簽字另見 JC-11 Proof；原來源 Pi 審查與部署收據只作歷史證據，不當成新 head 接受。
- P3 sender owner 的 accepted source、原生 UID／ACL／socket／sandbox、部署 owner 核准與完整 native matrix 仍 pending。
- 原 R023／R024 完整 browser／staging 發布門、真送／手機實收與自然監看驗收均未執行。
- 沒有安裝或 enable timer、修改正式／測試機、打 FinMind、真送通知、合併 PR；未執行 `imap:preview`／`imap:live`，未讀實際金鑰檔。
