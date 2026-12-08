# P4 專用 VM CI

## 歷史文件（2026-10 單線版）

本文與本 repo 的 `scripts/ci/` 描述 2026-10 單線版（`480fbc9`），不代表現行平行版，也不可照下方「重建」步驟維護現役 CI（自動檢查程式碼的系統）。現行原始碼在 GitHub repo [`qw2811569/jcv-ops` 的 `ci-control/`](https://github.com/qw2811569/jcv-ops/tree/main/ci-control)，查證說明見該 repo 的 [`docs/ci-control-audit.md`](https://github.com/qw2811569/jcv-ops/blob/main/docs/ci-control-audit.md)。要改 CI，請經 app space 協調者交由 Codex CI 在 jcv-ops 維護，不要改本 repo 的歷史控制程式。

現役控制程式與 runner 設定（執行 CI 工作的設定）位於 repo 外的 `/home/chenkuichen/.local/share/jcv-ci-control/`；控制程式包括 `wake.py`、`p4-wake.py`、`p4-guest.py`、`p4-register.sh`、`guest-control.py`。這是實際使用的安裝位置，與 jcv-ops 的原始碼分開。版本以 `~/.config/jcv-development/CI_ACCEPTANCE.md` 的 SHA256 雜湊（檔案版本指紋）為準：`beforeMetadataSha256`／`afterMetadataSha256` 的 `p4-ci-bundle`、`p4-parallel-bundle`（本次核對為第 504–505、518–519 行），以及 `controllerSha256`（第 693–698 行）；行號若變動，依欄位名稱查找。

JC-15 提出的四個差距與查證現況如下（依 app space 協調者 t2d 於 2026-11-12 的更新）：

- C1：喚醒只看 `queued`／`in_progress`，沒有看 `pending`／`waiting` 的工作。查證為部分成立；jcv-ops PR #3 的 merge commit `4d4576b` 已讓 wake 補看 `pending`／`waiting` 等狀態。
- C2：runner 的 systemd 單元（啟動與限制服務的設定）缺 `ProcSubset=all` 與 `ProtectKernelTunables=yes`。此項在 P4 的單元不成立，其餘 lane（各 repo 的 CI 執行通道）待日後在 CI 機唯讀確認。
- C3：客機清理只看主程序結束，沒有確認 cgroup（服務所屬的程序群組）裡是否還有殘留程序。查證為部分成立；`4d4576b` 已讓主 guest 與頂層 `p4-guest` 在清理前確認 cgroup 為空。
- C4：本 repo 的 CI 原始碼與文件過時。本次只補上歷史標示與現行維護入口，保留舊檔供既有檢查使用。

上述 wake、主 guest、頂層 `p4-guest` 三項修正都還沒安裝到現役位置，安裝須由本人另行授權；不能把 jcv-ops 已修正當成現役 CI 已套用。本任務不改程式、不改 CI 行為，也不執行安裝。

以下保留歷史內容，僅供追溯。

P4 `quick-checks`、`imap-tests` 預設使用 `[self-hosted, jcv-ci-1, p4]`，repo 級 runner 名稱 `jcv-ci-1-p4`。程式與候選可先複審；真正開通狀態及 GitHub run/job/runner 收據以本輪交接為準，不能由此文件推定已部署成功。

## 隔離與排程

- VM/project/帳號取共用環境頁並跑 check，操作前核 live instance ID。不可用舊外部 IP，也不操作正式或 staging。
- P4 OS 使用者 `jcvp4ci`；runner `/opt/jcv-p4-ci/runner`；work/home/tmp/toolcache/browser cache 在 `/srv/jcv-p4-ci/job`，狀態 `/var/lib/jcv-p4-ci`。P1 的 user、runner service、workspace、Git object cache 與 controller bytes 不更動。
- `jcv-p4-ci-runner.service` 低權限執行、無 sudo，封住 P1 三個根目錄、`/home`、其他 UID 的 `/proc`；由 P4 自己的 network unit 在原網路 restore 之後掛上 `JCV_CI_WORKER`，阻擋 metadata／private VM；不再重寫 P1 的 saved rules。`/dev/shm` 使用每個 service 的 256MiB 私有 tmpfs、PrivateIPC；`/dev/mqueue` 不可存取，跨 job 不保留 IPC。GitHub job 的 `contents:read` 臨時憑證仍由 Actions 管理，不注入宿主 GH／Google 憑證。
- root supervisor 在 serial port 3，只接受 status/register/audit；port 2 的原 P1 protocol 保留。註冊 token 當下由 P4 repo API 取得，僅經已核 fingerprint 且 echo off 的 SSH stdin／config environment，不放 argv、日誌或安裝包。runner 自身必要 credential 檔由 native runner 產生，root/group 0640，job 後刪除。
- 每個 runner 只接一個 job；root 先停止整個 systemd cgroup、確認 MainPID=0，再重建獨立 scratch、清掉 credentials。單次 admission 需要至少 30GiB，執行中低於 15GiB 停止。
- 開發機既有 `jcv-ci-wake.timer`／`wake.lock` 擴充 P4 queued jobs，保留 P1 demand、gcloud 帳號／失敗處理、月上限。P4 demand／serial／註冊錯誤只記 `p4-hold.json`；guest 失聯時用 GitHub runner＋in_progress job 證據核對，只有證明 P4 沒執行工作才讓 P1 接續，不寫全域 HOLD。P1 queued／active／已註冊 listener 優先；本次原生 PR 驗收可在已公告、沒有 P1 worker 的 bounded witness 租約內先驗兩個 P4 jobs，完成即恢復此優先序。P4 執行中不被搶停，兩個 repo 不同時 admission。
- 仍由原 P1 supervisor 負責 idle30 自動關機；它檢查全機 Runner.Worker，包含 P4。P4 註冊只重設一次 idle，不能每分鐘保溫造成永不關機。idle 關機後的 offline registration 下次由相應 repo wake 清理。

## 在 CI 跑什麼

`quick-checks` 安裝 Node 24、鎖檔 npm ci、檢查 admission/bootstrap，再跑原遊戲測試與 frozen-input integrity。IMAP、CI workflow 或 `scripts/ci/` 變更會再跑 `imap-tests`，離線 fixtures 與 Chromium checks；修改 CI 的 PR 自己也取得兩 job 證據。Chromium 與 Node toolcache 都寫 P4 scratch，不執行 `install --with-deps` 或 job sudo；VM 的既有 OS browser dependencies 由 native browser job 驗證。

不加入 WebKit 全矩陣。IMAP-R024 的發布候選完整瀏覽器驗收仍在測試機另案執行。

## 重建

1. 先讀共用環境頁/check、`CLAUDE.md` 與協調檔；先在協調檔公告維護，核對 P1 queued/in_progress jobs、repo runner 與 native guest。原 wake lock 內確認無執行中 job、native cleanup 完成才取得短暫維護租約；queued 工作可暫緩約 5–10 分鐘，不取消或停止 P1 merge admission。不能只看 ephemeral registration 已消失。
2. 在乾淨 worktree 取 `scripts/ci/`。跑 `python3 -B scripts/ci/p4-wake.test.py`、`python3 -B scripts/ci/p4-prepare.test.py`、shell syntax、`npm test`。以 fresh native VM JSON 與開發機已裝 `wake.py` 建立非秘密候選：
   ```sh
   python3 scripts/ci/p4-prepare.py VM-RECEIPT.json EXISTING-WAKE.py OUTPUT-DIR
   bash -n OUTPUT-DIR/startup-with-p4.sh
   # 升級既有 P4 時，第 4 個參數必須是上一輪 exact candidate 目錄。
   # generator 比對前一輪 startup/wake 原件，拒絕未知版本。
   ```
3. 在原 wake lock 內比對 native metadata 全部 hash 與 `candidate.json`，核 P1 guest 指紋／inactive、cleanup 收據及 GitHub 無執行中 P1 job。備份原 startup/wake。用既有 cloud account/project 維護途徑：stop CI VM → add-metadata（`startup-script=.../startup-with-p4.sh,p4-ci-bundle=.../p4-ci-bundle.json`）→ readback hash → start。保留 `ci-control-update` 原件；不改 P1 payload。
4. 原 bootstrap 完成後才安裝 P4；P4 在不作為 if 條件的獨立 subshell 內嚴格執行，curl／SHA 任一步失敗即退出，再由父層記 FAILED；不觸發原 P1 的 poweroff trap。unpack 前停止舊 P4 control/runner、MainPID=0 後換檔，再 restart，避免 enabled 舊 unit 與 startup 並行載舊碼。先用 port2 核 P1 原指紋；用 port3 status/audit 核 P4 安裝與 sandbox。P4 payload 包含 runner/control/network units、register/guest/install/network scripts，無秘密；runner archive 的固定 SHA256 由 installer 驗證。
5. 將 `p4-wake.py`、`p4-guest.py`、`p4-register.sh` 放開發機原 controller 目錄（root supervisor fingerprint 的非秘密來源）；原子套用 `wake-with-p4.py`，不改 timer。放開維護租約前檢查原 P1 guest/wrapper hash 不變。
6. 用 P4 PR 原生 `pull_request` 驗兩個 job 的所有 steps success（含 Complete job），保存 run/job/runner ID、checkout/workflow 來源及 root cleanup 收據；再檢查 P1 lane 可接續。沒有這些收據只能算候選。
7. 用 native receipt 更新共享現況，依 `shared-context.py` 既有 refresh-ci/check 程序及 autosync readback，不能直接手改 AI_CONTEXT.md。

新 VM 必須先依 O1 的既有 CI foundation 建回無 SA、專用網路、P1 bootstrap、SSH serial control 與原 idle30。P4 installer 不是整機佈建工具。control key／gh／gcloud auth 在開發端原安全機制重新建立，不從其他端搬運。

## 手動 hosted fallback

只有 `workflow_dispatch` 明確選 `runner=hosted` 才使用 `ubuntu-latest`；會消耗 hosted 分鐘。不設自動 quota fallback、不改 repo variable。workflow 合併到 default branch 後，可由 GitHub Actions 的 Run workflow 操作，或：

```sh
gh workflow run p4-ci.yml --repo qw2811569/jcv-courses --ref migration/standalone-20261007 -f runner=hosted
```

已排隊的 PR 不會因上述操作自動換 runner。原生 PR 始終使用 P4 labels。

## 回退

在無任何 P4 worker 的維護空窗，先恢復本輪備份的開發機 wake bytes（原子 replace，保留其他人的後續修改），讓 P4 不再 admission；P4 PR 不合併或回退 workflow route。保留新的 PR/head/run 原件，不冒充 hosted 已可用。

雲端復原須由 O1 在核對 metadata 沒有後續變更後，復原原 startup 並移除 `p4-ci-bundle`；停用 P4 control/runner/network units 及 P4 UID 的 OUTPUT rule，保留 P1 services/rules。不要只刪 P4 目錄，因 root supervisor 的 enabled unit 會重啟。清除前先核 P4 cgroup=0，原 scratch 可重建；原 P1 user/work/cache 不在刪除範圍。若 P4 安裝壞掉，保留原 wake 與 P1 路由，回報 native 失敗收據；不得發布「CI 已遷移」。
