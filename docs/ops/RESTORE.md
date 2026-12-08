# P4（jcv-courses）從 GitHub 復原手冊

- 建立：2026-10-15(Thu)，依本人指示「記住所有repo該怎麼備份或運用github就運用，不然到時候我vm額度沒了，要切換帳號就沒東西可以復原」。
- 原則：能復原的東西都在 GitHub（`qw2811569/jcv-courses`，private）；秘密一律不放 GitHub，只記放在哪、怎麼重新取得。
- 維護：每次新增 repo 外的排程、部署包或資料位置，就更新本檔。

## 1. 在 GitHub 上的東西

| 內容 | 位置 |
| --- | --- |
| 課程、遊戲、教材、IMAP 規格、三方討論、複審、本人裁示（`owner-rulings.jsonl`）、估值三把尺標準、同業名單 | 主線 `migration/standalone-20261007` |
| 正式現行 IMAP 程式（v3.3） | `feat/imap-v33-continuous`；併主線的 PR #2 進行中 |
| v3.4 候選 | `feat/imap-v34` |
| 回測研究程式、預登記、報告 | `research/imap-backtest` |
| GitHub hosted CI 試跑 | `ci/imap-hosted-pilot` |
| 正式部署 exact tar（v3.3 b33c3e37、回滾 v3.2 fee08f27、v3.4 候選 de4f9c08）與 v3.3 驗收證據 | Release `imap-artifacts-20261015`（附 SHA256SUMS） |
| 開發機上的 P4 排程（systemd user units、派工 brief／run.sh） | `docs/ops/dev-vm-p4/` |
| Claude 在 P4 的記憶檔（工作偏好與規則） | `docs/ai-memory/claude-p4/` |
| 輕量 CI | `.github/workflows/p4-ci.yml`；預設 `jcv-ci-1` 的 P4 repo runner；建置與復原見 `docs/ops/ci-p4.md` |

## 2. 不在 GitHub、但復原要知道的

| 內容 | 現在位置 | 怎麼復原 |
| --- | --- | --- |
| 正式 IMAP 資料（每日 raw、release、status） | 正式機 `jcv-dev:/srv/jcv-imap` | 每日 17:05、23:20 由開發機排程（`docs/ops/dev-vm-p4/backup/imap-daily-backup.sh`）以唯讀 reader 把 status／latest／packet／release 推進 GitHub 分支 `data/imap-daily`（自 2026-10-15 起）；raw 原始行情與更早的版本仍只在正式機 |
| 回測原始行情與財報（約 2.7 GiB） | 開發機 `/mnt/data/jcv-imap-research/` | 用 `research/imap-backtest` 的腳本重抓（FinMind 研究額度與官方端點）；呼叫台帳在同目錄 |
| 部署過程收據、舊候選、測試機設定包 | 開發機 `~/.local/share/jcv-imap-*` | 重要的已放 Release；其餘可從對應 commit 重建 |
| FinMind token | P1 `.env.local`、正式 `/etc/jcv-imap.env` | 本人帳號重新取得；不放 GitHub |
| 正式／測試 Basic Auth、SSH reader／deploy key、Telegram 憑證 | 正式機 `/etc`、開發機 `~/.ssh`、P3 | 由 O1／本人重新發行；不放 GitHub |
| 共用環境事實（VM、project、帳號） | `~/.config/jcv-development/`（Codex／O1 維護） | 由 O1 依其 repo 重建 |

## 3. 換新機器或新帳號時

1. `gh repo clone qw2811569/jcv-courses`；`npm ci`；`npm run install:browsers`。
2. IMAP 開發：checkout `feat/imap-v34`（或主線合併後的版本），跑 `npm test`、`npm run test:imap`。
3. 正式機重建：由 O1 依 `migration/p4-release-readiness.md` 與部署報告建立 VM、使用者、nginx 路由與 root helper；部署 Release 中的 exact tar（核對 SHA256SUMS），並依核准流程把 SHA 加入 `approved-bundles.json`。
4. 秘密：依第 2 節重新發行並放回原位置。
5. 排程：參考 `docs/ops/dev-vm-p4/` 重新建立需要的 timer（已過期的一次性排程不必重建）。
