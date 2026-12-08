---
name: gcp-budget
description: GCP 每次儲值 US$300 供全部 VM，用完全停（含正式）；P4 每次開關測試機要把區間記進 P1 的估算 config
metadata:
  node_type: memory
  type: project
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-13T09:49:12.967Z
---

本人 2026-10-13（經 P1 轉達）：GCP 每次儲值 US$300 給所有 VM，用完會全部停機，正式機也一起停；剩 US$50 時要提醒本人。計算起點是 2026-10-12 帳單重綁那一刻。P1 的估算工具是 `/home/chenkuichen/app/test/.tmp/tools/gcp-spend-estimate.py`，設定在 `.tmp/gcp-spend/config.json`，由 timer `jcv-gcp-spend` 每天 09:00／21:00 跑。首算每天約 US$18.3，估計 2026-10-26 前後只剩 US$50。

**Why:** 測試機是按需開機，沒記開機時間會低估費用；額度用完時正式機產業地圖也會停。

**How to apply:** P4 派工只要會 start／stop jcv-staging，brief 就要求以 native `gcloud compute operations list` 的時間（start 取 insertTime、stop 取 endTime，換算 +08:00），把區間追加到 config 裡 jcv-staging 的 `running` 陣列。測試做完立即關機。看到 session-coordination.md 出現「gcp-spend ⚠」就告訴本人。相關：[[ci-placement]]
