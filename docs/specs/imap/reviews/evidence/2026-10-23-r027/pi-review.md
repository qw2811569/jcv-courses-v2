YES

範圍：僅接受本檔案包內「日上限 40 的 runtime 邏輯＋直接相關測試」之靜態工程審查；不代表 CI 通過、部署授權、正式 quota 可用或 full release 驗收。未修改 source、未執行任何測試、未查外部資料。

## 審查結論

- `lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs`：`DAILY_LIMIT = 40`；同日 counter 取 `previous.calls`，不以舊 `limit` 欄位重設。舊 `{ calls:20, limit:20 }` 合法，下次呼叫持久化為 `{ calls:21, limit:40 }`。換日才將 calls 歸零。
- `countCall()` 仍先驗證 counter，再以 `calls < DAILY_LIMIT` gate，原子寫入後才送 transport。第 40 次可送，第 41 次在 wire 前拒絕；calls=40 為有效但已耗盡狀態，不會誤報 state invalid。
- `checkQuota()` 也先 `countCall()` 再呼叫 user_info；資料請求同樣先計次，HTTP 錯誤、transport throw/timeout、回應解析或 quota 驗證失敗均不退款。計數寫入失敗則不送 wire。
- budget 讀寫、quota 與資料 transport 仍包在相同 `withFileLock` 中；`run-lock.mjs` 所見為 kernel flock＋legacy directory 協調，不因上限數值增加而改鎖路徑或生命週期。
- cache hit 分支仍在 `countCall()` 前返回；cache identity/hash/secret 檢查保留。unverified refresh 仍先持久化計次與 refresh 次數，單 URL 每日 refresh 上限仍為 2。
- reserve 語意仍是 quota preflight `remaining >= requiredCalls + reserve`，送資料前 `remaining > reserve`，實際嘗試後遞減 remaining；本地 40 次上限不取代共享帳號 quota/reserve gate。

## 測試核對

`lecture/新手投資講座/industry-map/pipeline/live.test.mjs`：
- 新增舊 calls20/limit20 同日升限測試，固定 Taipei 日期並 deepEqual 完整 counter 與 wires=1，能抓出歸零、拒絕舊 limit 或未更新 metadata 的回歸。
- hard40 案例為 1 次 quota＋39 次 HTTP 失敗＝40；另一 client 的 quota 請求被拒，總 wire/calls 維持 40，邊界與跨 client 持久化斷言正確。
- fresh child fixture 改 calls=40，要求精確 `FINMIND_DAILY_LIMIT`，可防 fresh process 繞過本地 counter。
- shared-budget 案例仍覆蓋跨 client cache hit、不額外資料 wire 與 counter=3。

`lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs`：
- exhausted fixture 改 calls=40 與 runtime 相符；CAS replay 驗證 counter bytes 完全不變、actualCalls=0，缺資料要求 preflight，變更直接相關。
- 注意此 fixture 的日期固定為歷史日期，故它證明的是 CAS replay 不動 counter，不能單獨作為「當日 quota 已耗盡仍可 replay」的執行見證；當日耗盡阻擋由 hard40/child 測試負責。這不是本輪常數修補的阻擋。

未發現本輪邏輯或直接相關測試的阻擋缺陷。主責回報的 4＋6 項 fake transport PASS 僅為轉述，本 worker 未重跑，不提升為 CI 或正式驗收。

## 未解風險／部署阻擋

1. 缺 PR13 source3b8e259／正式 tar9ddea217 的原始 bytes、基準 diff 與完整 repo tree。本包只能確認候選邏輯符合上述語意，無法獨立證明「相較 base 唯一 runtime 差異只有 20→40」或 PR 確實只改三檔；此 exact-diff 證明須由主責補齊。鎖/cache/reserve 的歷史 byte 不變亦不能由單一候選快照證實。
2. 依 brief，PR13 exact 僅單 job workflow，且預定 target `fix/imap-8908-market-migration` 無 CI trigger；兩 job 綠燈尚未滿足，不得部署。workflow bytes 與 native job 證據不在本包，未獨立驗證。
3. tar 與 manifest metadata 同步尚待主責驗證，不能視為已完成。候選 SHA 清單只是檔案包身分，不等於 tar／CI checkout 身分。
4. hard40 與 child 等既有測試未固定 now，極端跨 Taipei 午夜可能造成 flake；新升限測試已固定時間。若需可重現跨日邊界驗收，另補 fake clock 測試；不是本輪新引入缺陷。

## 建議主責驗收（repo root；本 worker 未執行）

```sh
# 最小 4 項 budget 回歸
node --test --test-name-pattern='shared budget survives|raising the daily limit|hard 40 limit|fresh child process' 'lecture/新手投資講座/industry-map/pipeline/live.test.mjs'
# data-tiers 全 6 項
node --test 'lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs'
# 擴大確認 quota fail-closed、concurrency 與既有整合回歸
node --test 'lecture/新手投資講座/industry-map/pipeline/live.test.mjs' 'lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs'
# 核對本輪 exact diff（需主責 repo 具備基準 object）
git diff --check 3b8e259 HEAD
git diff --stat 3b8e259 HEAD
git diff 3b8e259 HEAD -- 'lecture/新手投資講座/industry-map/pipeline/finmind-budget.mjs' 'lecture/新手投資講座/industry-map/pipeline/live.test.mjs' 'lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs'
```

另外須依既有受控流程取得 exact source 的兩 job CI 綠燈及 tar/manifest 一致性證據；缺 workflow/operator/manifest 檔案，這裡不猜其驗收命令。

## 已讀候選身分（工具回傳 SHA256）

- `finmind-budget.mjs`: `d553d8c7d738449411f3c0844b98f2c3f25df266bcddf526618d37f4c8eb6750`
- `live.test.mjs`: `c18f6c0fb912d34557c55cd9c5ed99d9295de88e9f661f4e81ee3e5c82d40994`
- `data-tiers.test.mjs`: `fad6d691ba6368ab52db0bba9ed05eebaf95e78afd65ac0ba0ca3437fcb58b5f`
- `run-lock.mjs`: `b7005b48248c5feaa5788b0b3275cdb1e2687f73fae79e03e624f96e0aafa0f0`
