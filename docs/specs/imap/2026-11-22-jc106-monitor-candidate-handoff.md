# JC-106 監看候選包交接

監看把後續 STOP 追加到原事故，保留原通知文字及送達紀錄。新通知顯示現役原因碼，巡檢可以核對最新一場的原因和細節碼。本人本票不用動手。安裝到正式機須另開維運票，由本人在選項卡核准後執行。

## 候選包

- 最終候選是開發機 `/home/chenkuichen/.local/share/jcv-monitor-candidates-20261122/round-5/` 的 `program.tar`。`SOURCE.txt` 記錄打包來源 `481583b3aebeaafd94f73e09a5aa8b2c476ff58d`。`SHA256SUMS` 記錄 tar 的 SHA-256 `a9eb8d72f4e86b0e736f71a8eff06c431d543d7d4561d5a64917cd17ad36e7ae`（2,068,480 bytes），以及 `program/manifest.json` 的 SHA-256 `4c7b1fbd058536809be1adbd21751fb115f150d6c5b2eda0328db5a4262cb8e5`。
- `monitor-package.py verify` 通過。完整清單在 `program/manifest.json` 的 `files`，逐檔記錄路徑、大小、權限和 SHA-256。564 個內容檔中，27 個為監看程式、設定與匯入的資料，537 個來自五個鎖版 npm 套件。封存檔另含 `manifest.json`，全部內容已比對清單指紋。
- 前四輪候選已作廢，只保留供查證，指紋留在各輪的 `SHA256SUMS`。第四輪 manifest SHA-256 `6608fdad17fc2a60bf5c305c323cd3613d9db177d6de0da93c737c46ee1881ab` 未通過獨立審查。失敗計數通知在 watchdog 標記逾時前可能已用較早場次的原因入列。修正版補驗從 `stopped` 到 `stale` 的輪詢順序。
- 正式安裝沿用 [JC-53 監看交接](2026-11-15-production-monitor-handoff.md) 的現有讀取權限、服務和保護範圍。正式主機使用已驗指紋的封存包。

## 安裝前後檢查

1. 安裝前在開發機核對 tar SHA-256，再用 `python3 -B scripts/imap/monitor-package.py verify EXTRACTED_PROGRAM --manifest-sha APPROVED_MANIFEST_SHA` 驗展開檔案。維運須讀回目前的監看指標、兩個排程和三個服務的有效設定與權限。保留兩份 `outbox.json` 的安裝前指紋、事件 ID、原文與狀態，核對可用的回退程式目錄。核准的維運票須選排程安全時段，等當輪監看收尾再切換。
2. 主監看、心跳監看及唯讀服務的入口都透過 `/opt/jcv-imap-monitor/current`。先按下節確認發送停用，維運再以原子方式切換此指標至驗過的 `releases/<tar SHA>`，依既有程序重啟唯讀服務並恢復兩個排程原有狀態。讀回新指標、服務入口與權限，等下一輪自然監看，核對主監看心跳及巡檢結果。若當輪沒有可對照的 STOP，等有收據再驗場次與原因。發布程式、已發布網站、帳本和 P3 轉送服務照常運作。
3. 用原 `firstAttemptId` 對回同一筆 `consecutive-stops`，比對原事件 ID、文字與送達紀錄，並將最新場次及原因對回發布收據。`stopObservation.attemptIds` 是已觀察到的不重複 attempt ID。最新場次有 `latestAttemptId`、`latestStartedAt`、`latestReasonCode` 和 `latestDetailCode`，分別記 ID、開跑時間、原因碼和細節碼。舊紀錄可能沒有 `stopObservation`，要等唯讀服務取得以相同首場為起點的連續 STOP 收據才會補欄位。舊通知上的場數和原因仍是建立當時的內容。

OPS-38 的 `stop-history.py` 從原通知文字取場數和原因。正式安裝票可用下方唯讀查詢確認新增欄位，並在同一票更新原巡檢的輸出欄位。下方指令要在有讀取權限的核准維運流程執行，輸出只列巡檢欄位。

```sh
python3 -B - /var/lib/jcv-imap-monitor/outbox.json <<'PY'
import json
import sys
from pathlib import Path

state = json.loads(Path(sys.argv[1]).read_bytes())
for event in state['outbox']:
    if event['type'] == 'consecutive-stops':
        fields = ('id', 'firstAttemptId', 'state', 'stopObservation')
        print(json.dumps({key: event.get(key) for key in fields}, ensure_ascii=False))
PY
```

## 回退與通知啟用的順序

- 回退到 OPS-17 的 `f22e38ab7308a11ada603a58f006d8028a2d61992fb11af23e4ee782318e994f`，須先核對該目錄和 manifest SHA-256 `bde444035e44aad56eeea9c9023ac1788b5a93a0155d492f0478641e88420c87`。暫停兩個監看排程的下一次觸發，等執行中的服務收尾，再原子切回 `/opt/jcv-imap-monitor/releases/<上述 tar SHA>`。保留目前兩份 outbox、事件 ID、送達紀錄、心跳及 `monitor.flock`。兩版沿用 `imap.monitor/v1`，回退前先用副本驗舊程式能讀取現在的 outbox。回切後先恢復唯讀服務和主監看，等主監看寫出回退版心跳才恢復獨立心跳排程，避免舊版把新版原因碼視為無效心跳。最後讀回兩個排程、心跳、事件及生效設定。
- OPS-38 通知上線草稿 pin `e1942ecbf3f5fa9e62c69559bb8d8ec2121dae8567b1e11b16db27d10d3215c9` 固定驗 `f22e38ab…`。若先裝 JC-106，維持發送停用。後續啟用票須依新包重封控制清單，驗證並審查啟用、`rollback-check` 和 `rollback`，保留既有不補送政策。啟用仍須確認 P3 轉送入口、收件人及手機實收。
- 若 `e1942ecb…` 已用於啟用發送，維運須在仍指向 `f22e38ab…` 時取得停用授權，以原 pin 跑 `rollback-check` 再跑 `rollback`。確認 `SENDER_DISABLED_RESTORED`，讀回兩個服務的有效設定，並在下一輪自然監看確認兩邊均停用發送，再切換監看包。原 pin 對新包會回 `current_release_drift`。若新包日後已用新 pin 啟用發送，要回退監看程式時，先用新 pin 驗證並停用發送，再切回舊包。任何一步無法確認停用，就停在原版本交維運查核。
