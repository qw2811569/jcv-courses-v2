---
name: ci-placement
description: "CI 不放測試機、不開新 VM；GitHub Free 每月 2,000 分鐘（四個 private repo 共用）先用完，先量分鐘再定頻率"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-13T09:32:33.105Z
---

本人裁示（2026-10-13，經 P1 轉達原話）：「ci沒有人會放在測試機，還是你們要再多開一個vm？然後github每個月免費能用的就先用完」。

**Why:** 測試機 jcv-staging 平時 TERMINATED、按需開機（常開約 US$113／月），不是 CI 主機；本人不想為 CI 多開 VM。GitHub Free 的 2,000 分鐘是 owner 四個 private repo 共用，帳號沒綁卡，用完就封鎖、不扣款。

**How to apply:** P4 的瀏覽器矩陣如果要搬離開發機，用 private repo 的 GitHub-hosted runner（ubuntu，Playwright WebKit）。先跑一次 pilot 量計費分鐘，再決定頻率，只在發布候選時跑，不要每次 push 都跑，避免吃光共用額度。版本上線前的測試機遠端驗收（部署候選到 staging、經 HTTPS 驗）照舊，那是整合驗收，不算 CI。本人 2026-10-13 深夜再補（經 P1 轉達）：所有自動檢查（含 P4 WebKit 瀏覽器測試）都搬到 CI，開發機只給 AI 寫程式，之後不再需要協調安靜時段。hosted 額度不夠時，P1 的 CI 專用 VM 穩定後會開放給 P4 當 self-hosted 第二跑道。相關：[[disk-pressure-notify-peers]]
