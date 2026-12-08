---
name: disk-pressure-notify-peers
description: 硬碟不夠時主動用 SendMessage 通知其他對話各自查占用，不只清自己的、不等本人轉達
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-09T18:24:59.110Z
---

本人指示（2026-10-10）：「容量不夠，就呼叫其他對話叫他們看哪邊出問題」。硬碟接近或低於 20G 時，先量出主要占用與所屬 repo，用 ListAgents 找對應對話（例如 P1 的 test-ea、P3 的 jcv-podcast-*、P2 的 jcv-agent-bridge-*），以 SendMessage 附上量測數字請它們回收自己的東西；別人的檔案仍不自己刪。

**Why:** 2026-10-09 硬碟兩度掉到 8.5G／12G，大頭是 P1 worktree 38G、npm 暫存 9G、共用 Codex sessions 15G；P4 自清只有幾 G，靠本人轉貼訊息太慢。

**How to apply:** 開重工作前 `df -h /`；<25G 就量 `du` 前幾名並通知各 owner，<20G 停新重工作並通知。訊息第一行寫清楚剩多少、請它做什麼。相關：[[disk-hygiene]]
