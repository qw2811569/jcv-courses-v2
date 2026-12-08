# v3.4 鎖的跨版本相容修正

日期：2026-10-16(Fri)。範圍：開發程式與測試；未開測試機、未部署、未連正式機，FinMind／Telegram 皆未呼叫。

採方案 (a) 加強版：publish／budget 改用獨立 `.flock`，helper 持有 flock 後原子取得舊版同名 mkdir gate，callback 完成或 Node owner 死亡時由 helper 清除自己的空目錄。避免只檢查舊目錄所留下的競爭窗口，並讓舊版在新版寫入期間也判忙。run 保留 `state/run.lock` 與既有等鎖規則，因 v3.3 本來就用 kernel flock。

v3.3 逐檔核對來源為 Git `23049d12d463ef56193e40bb554d543f4c171448`；bundle `b33c3e37…` 不是 commit。publish／budget 用 mkdir，run 用 flock。鎖對照表與回滾程序見 [發布準備清單](../../../../migration/p4-release-readiness.md)。

舊版沒有 PID／期限／stale 自動回收規則，因此舊版 crash 遺留目錄一律保持 busy，不猜測並刪鎖。復原需先停止所有 writer、取得既有 admin／run 與相關 kernel locks，保留收據後把孤兒原子 rename 至唯一 backup，再重試；這是 operator 例外流程，並非自動 stale 回收。修正版正常退出及 Node owner SIGTERM／SIGKILL 後回滾不需手動處理。

## 驗證

| 驗證 | 結果 |
| --- | --- |
| 鎖回歸 | 18/18；涵蓋三種鎖雙向互斥／回滾、owner crash、真舊版 crash 孤兒保留與 drain 復原、regular file 保留 |
| 修正前反證 | 初版同一組 16 案例為 6 PASS／10 FAIL；修正後全部通過，再補兩個 regular-file 案例 |
| `npm test` | 64/64；`check:frozen` 105 檔 PASS |
| `npm run test:imap` | 530/530；包含下述誤觸，不能宣稱符合零瀏覽器限制 |
| 最終 fixture 路徑重跑鎖測試 | 18/18；未啟動瀏覽器 |
| 交付檔秘密／帳密／個資 pattern scan | PASS；逐檔 SHA 收據在 `.tmp/v34-lock-compat/secret-scan.json` |

**執行偏差：** 執行前漏查 `test:imap` 內嵌的 browser gates，導致開發機誤啟動 Chromium，違反本次禁止開發機瀏覽器的要求。發現後嘗試停止時，命令已於 93.3 秒完成，exit 0；後續 process readback 無存活 Chromium。沒有執行另支完整瀏覽器矩陣。五份被測試改寫的 `boundary-*-receipt.json` 已先另存 `.tmp/v34-lock-compat/accidental-browser-receipts/`，再恢復開工 HEAD 原件，不納入交付。原始 log 與偏差／還原收據留在同目錄；本次不把誤觸描述為未執行。

v3.3 fixture 放在 `pipeline/test/legacy-v33-locks.mjs`，沿用既有 bundle／codeClosure 的 test 排除規則，不加入 runtime。沒有重建或覆寫 exact tar `de4f9c08db65c10b2a2ee8faf83e44ad53f644b31338fa56f8ea31f5c1fe48c3`；未產生新候選 tar，既有 v3.4 完整矩陣 NO-GO 不變。
