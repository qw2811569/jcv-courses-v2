# G-DATA-03 官方母體變動 contract

本線只處理官方市場身分，不改研究、評分或額度。官方 preflight 位於同一 run lock 內、`createBudgetFetch`／`user_info` 前；同一批 close/profile bytes 由 `admitOfficialMarket` 解析一次並交給 `ingestMarket`，不得 profile refetch。

## 已落地的受信任 consumer 邊界

新 listing 由 baseline/current membership delta 與 profile 的明確 listing date 決定。來源必須先通過 exact URL、原 bytes、SHA-256、byte length、fetchedAt、CAS index/raw 驗證，再由 admission controller 寫入獨立 `official-admissions` membership ledger。snapshot 的穩定 `contextRef` 只引用該 ledger；receipt 自簽、任意 `storeRaw` index 或 caller 自填 context 都不能選擇自己的 trust root。

live admitted inputs 同時綁 trade date、完整 baseline identity（含受信任 profile 的簡稱／全名身分）、profile rows、official close maps 與 deterministic sample，並在第一個 FinMind request 前核對。snapshot validator、assemble 與 publish 由受信任 evidence root 重開 ledger，且每個 embedded event 必須是 ledger closure 內 exact URL/hash/fetchedAt/bytes 的成員；JSON roundtrip 不依賴 JS object identity。legacy 無 context 只保留 exact pinned 8908 receipt，`controlled-cas/v1` 自簽事件不得降級進入 legacy trust。

name-only change 不是 action，不取 action URL、不阻擋。多份 compatible evidence 不應被當成 conflict；code/kind/market/effective date 真矛盾則 `G-DATA-03`。本機 ledger 證明 pipeline admission membership，不是官方數位簽章，也不抵抗完全控制同一 UID/trusted state 的攻擊者。

## S2 official-action window closure

`officialActionUrls(tradeDate)` keeps the original current-year contract.  A
caller that has an admitted baseline may pass `{ baselineDate }`; the function
then returns the two year-independent TWSE endpoints once and one confirmed
TPEx `date=YYYY&response=json` endpoint for every civil year from the baseline
through the trade date, inclusive.  Invalid civil ordering fails closed.

TPEx continuation pages remain exact, individually CAS-backed official bytes.
Because those pages expose top-level `data` without repeating the initial
page's `tables[0].fields`, the collector attaches the verified initial header
as receipt metadata (`tableFields`); it never inserts fields into, reserializes,
or re-hashes the official response body.

TWSE-to-TPEx transfers require a same-code, same-name, same-effective-date pair:
a TWSE delisting and a TPEx profile listing.  Their canonical transfer receipt
retains both complete source receipts.  Observation dates, reasons, or either
source alone are insufficient.

`run-live` closes a complete-CAS replay in bounded stages. It first reopens the
existing market/profile/filings plan and compares verified profile membership
with the admitted baseline. Unchanged, name-only, or addition-only membership
adds no action dependencies; a market transfer or removal adds only the
baseline-to-trade-date action roots, derives continuation URLs from each verified initial
`totalCount`, and requires that exact final closure before zero-HTTP replay.

Every source used by transition resolution (including every TPEx page and both
reverse-transfer constituents) is retained in the live admission ledger.
Fresh-process validation reopens that full closure from the trusted evidence
root before accepting an embedded migration receipt.

The historical 8908 shortcut is selected only when the shared planner/resolver
can resolve the exact pinned effective date inside `(baselineDate, tradeDate]`;
outside that interval it follows the ordinary controlled action path and fails
typed/free before quota. A saved full snapshot also retains its original
`marketBaseline` and `evidenceRoot` lineage through later critical-early inputs,
so both controller and publish revalidation use the same trust closure.
