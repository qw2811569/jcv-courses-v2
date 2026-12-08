# IMAP v2 O1 窗口：驗收未完成，已回復原狀

日期：2026-10-09(Fri)。結果 `ACCEPTANCE_INCOMPLETE_RESTORED`。授權來自本次工單；候選 `feat/imap-v2-release` @ `965434d`，Claude 審查 SHA256 `51750c1f10b794422afc12ea3691c7ee5428c4f5e4f63e413ebbcdace6bd729b`。共用 revision 5 check PASS；gcloud 非互動憑證可用。

精確核准 bundle 成功經專用 deploy key 發布，v2、full scope、資源 SHA、八時段 timer、nginx 專屬兩檔路徑、未登入 401／拒絕 assets 403 及回滾演練有正式 native 證據。沒有登入後 font 200／response MIME／browser 證據。20 方向所有當期欄位不變，但相對指定 packet 還有歷史 diff／baselineRef 差異；原生 NextElapse 今晚 22:40 與工單寫的週一 15:10 不符。因此依 runbook 回復原 bundle、payload、nginx、timer、allowlist；最終各項 bytes／SHA 相同，正式保持原版。

| 項目 | 結果 |
| --- | --- |
| 候選 bundle SHA | `e43083cdcbad56532574431b00403639928b7e4b00954d10f3713dcb1046944a` |
| 候選 manifest SHA | `051e48aeeeb5db655b0a75d20c735ffbd6a857282e6d7df647a054f60b79921a` |
| 候選最後 release | `20261009-2026-7b987e17`，full，原件保留 |
| 最終 current release | `20261008-0000-a5eea5b3`（原版） |
| packet | 20 方向當期所有欄位相同；53 個 reference 差異逐欄保存 |
| 回滾／回到 v2 | 1.658 秒／1.296 秒（CLI 完整往返）；回復整包是後續獨立操作 |
| FinMind | 三次 service run 各 0 呼叫／23 cache hits，總呼叫 0 |
| timer | 恢復原四時段，enabled／active；NextElapse `2026-10-09(Fri) 22:40 Asia/Taipei` |
| 八時段候選下一早版 | `2026-10-12(Mon) 15:10 Asia/Taipei`，核准日曆交易日，但候選已撤回 |
| 回復後旁站 | Bridge／P1／課程頁 200；Podcast／IMAP 未登入 401 |
| 磁碟 | `/dev/root 49G 31G 18G 65% /` |
| 存取窗口 | 單一 root SSH session；30 分鐘到期 public-key bootstrap 用畢撤銷、確認 absent、本次產生的本機 key 刪除；專用 key 不變 |

收據索引：[receipt.json](receipt.json)。正式候選讀回：[native-final.json](native-final.json)、[candidate-final-packet.json](candidate-final-packet.json)、[candidate-final-release.json](candidate-final-release.json)、[candidate-final-comparison.json](candidate-final-comparison.json)。最終回復：[restored-native.json](restored-native.json)、[restored-status.json](restored-status.json)、[restored-latest.json](restored-latest.json)、[restored-health.json](restored-health.json)。

未完成：登入後 font／MIME／browser 驗收；packet 歷史差異驗收口徑；`NextElapse` 應指原生下一觸發還是下一早版；真正下一交易日早版／earlyConfirmed／通知送達。不得把候選已成功發布的證據寫成最終已上線。
