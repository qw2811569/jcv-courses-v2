---
name: pi-dispatch-timeout
description: Pi 派工不要自己設短時限；manifest timeoutSec 直接用 runner 上限 3600
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6e96c797-374e-41b2-8445-4aaf5e230b5c
  modified: 2026-10-08T08:22:48.882Z
---

派 Pi（`jcv-agent-bridge/scripts/launch-pi.sh`）時，manifest 的 `timeoutSec` 不要自設 1200 這類短值，直接用上限 3600。上限寫在 P2 的 `scripts/lib/pi-task-tools.mjs`（`timeoutSecCap: 3600`，預設 900），要更長得由 P2 主責改 cap。

**Why:** 2026-10-08 IMAP 規格複審，我設 1200 秒，Pi 寫完審查後被停、receipt 變 `timeout`；本人說「pi 不用限定只能二十分鐘」，Codex 派工本來就沒時限，兩邊應一致。

**How to apply:** 每次寫 Pi manifest 都填 `"timeoutSec": 3600`；回報時不要把 runner 預設當成本人要的限制。相關：[[pi-cli-upgrade-hold]]
