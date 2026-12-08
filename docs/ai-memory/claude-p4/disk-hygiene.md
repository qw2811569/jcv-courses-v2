---
name: disk-hygiene
description: jcv-code-dev 硬碟會被多對話吃光；開重工作前 df -h /，用完清自己的暫存與 worktree
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-08T19:30:59.853Z
---

本人要求（2026-10-09 經 P1 對話 test-ea 轉達）：硬碟別用到耗盡。開大工作前先 `df -h /`（完整測試、mutation、建 worktree、npm install、build）；自己用完的暫存、log、clone、worktree 做完就清；別人的檔不動；剩不到 20G 時不開新重工作，先在 `/home/chenkuichen/app/test/.tmp/session-coordination.md` 追加一行通知。

**Why:** 2026-10-09 幾小時內 / 從約 80G 掉到 53G。jcv-courses 的每個 IMAP worktree 約 1.7–2.9G（含 375MB 原件封存 `industry-map/archive/`），派 Codex 每階段開一個新 worktree 會快速累積；驗收用的 GitHub clone 也有 2G。

**How to apply:** 派 Codex 時要求沿用或回收前一階段 worktree；每階段複審完，移除「已推送、無未提交變更、無程序使用」的舊 worktree（`git worktree remove`，保留分支）；刪檔用寫死的絕對路徑，不用可能為空的變數。相關：[[pi-dispatch-timeout]]
