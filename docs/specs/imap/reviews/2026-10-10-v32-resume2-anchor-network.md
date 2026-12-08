# IMAP v3.2 N-57：完整入站後狀態讀回與 reload 競態

第一輪完整結果為 540 matrix＋3 fault、58,797 checks、0 FAIL，fingerprint `4201551ca17e7e34ddf3b29f9f5c1ef652bb5e3143f814fe894340f5c71f5457`。第二輪 Firefox heat-8 414px 的唯一失敗為 `network.failed`：`/industry-map/status.json` → `NS_BINDING_ABORTED`。該輪受控停止，不能當成完整兩輪 PASS；owned PID 剩餘 0，候選／staging 未啟動。

原生單頁 Firefox 的相同頁面診斷，僅對 status response 加 500ms 控制延遲：帶錨點 entry 通過時 status request 7 尚未完成，接著測試 reload，request 7 在 17617ms 被取消。修後每次刻意離開頁面前及完整入站後，等待本頁 status `.ok` 讀回（原 3000ms 上限），並把正常狀態文案納入 direct-anchor evidence／斷言；相同延遲下 23259ms 完成、所有頁面 checks PASS、requestfailed 0。

`network.failed` 沒有濾掉取消，也未移除網路斷言、增加 timeout、停用輪詢、注入狀態或修改 product renderer。根因是測試自行 reload 還沒完成狀態讀回的頁面；資源 load 並不是已證明的唯一成因。診斷不取代完整驗收。

[修前／修後與來源收據](evidence/2026-10-10-v32/resume2-anchor-network/source.json)。舊完整第一輪、第二輪所有當時產物共 1043 檔已逐檔 hash 驗證封存；archive SHA256 `fa8243fecefa3f2bf02bbf4f49ca121d42e84c6beb9b875c12835b3f8c42c6c3`，路徑見 stopped-full.json。修後三引擎 smoke、Claude/Pi delta static review、完整 local/HTTPS 與回歸仍待驗。
