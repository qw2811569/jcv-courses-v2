# P4 v3.5 S1 free-gate implementation report

- Exact base: `3b8e259a5d03faaef5c5eeb070b5ccc3a74424f0` (`HEAD` was verified directly; branch name was not used as the base assertion).
- Scope: minimal S1 changes only. No external data, real network, FinMind, browser, deploy, research, scoring, quota, raw-store, or publication implementation was changed.

## Final path list

- `lecture/新手投資講座/industry-map/pipeline/run-live.mjs`
- `lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs`
- `lecture/新手投資講座/industry-map/pipeline/assemble.mjs` (only exports the existing filings validator; `calculateDirections` is unchanged)
- `lecture/新手投資講座/industry-map/pipeline/baseline-admission.mjs` (new)
- `.codex-review/s1-free-gates.md` (this report)

## Free-gate producer / consumer inventory and ordering proof

For a full run, `run-live.mjs` now performs the following before `createBudgetFetch()` and its `checkQuota()` (`user_info`), and before `ingestMarket()` can request any FinMind dataset:

1. Calendar/run-date selection and full/early scope selection.
2. Judgment/rubric file identity, effective-window, approval, schema, and local rule checks. Approval remains before schema classification so an edited unapproved factor retains the original `G-ENG-02` policy instead of being reclassified as `G-ENG-01`.
3. Active baseline load, then `admitBaseline()`: baseline shape/hash/reproduction/future-date checks and the existing same-rubric or owner-approved parent rule-transition predicates. This is full-run-only, preserving early-run order/contracts; `assemble()` retains its original baseline admission order and typed `G-DIFF-01` behavior.
4. `admitOfficialMarket()` fetches only TWSE/TPEx official close/profile inputs, validates returned date/year, status, nonempty/complete profile-close coverage, duplicate/market/critical-code identity, and deterministic addition/removal/transfer admission. The exact reviewed 8908 transfer remains admitted through `reviewedMarketTransfer()`; no automatic migration was added.
5. `ingestFilings()` fetches only official filing sources and the exported existing `validateFilings()` applies observed-date, future-date, schema, coverage, duplicate, source, and period checks.
6. Only after all above pass does an incomplete-cache run construct the budget fetch and call `checkQuota()`. Provider price/adjusted/index/event requests and provider-derived calculations remain in `ingestMarket()` after that boundary.

The admitted official market object and admitted filing snapshot are passed into their existing downstream consumers. Consequently successful runs do not repeat those official HTTP requests. Full-cache replay remains quota-free: its local replay plan is constructed before admission, the official/filing bytes are admitted through that replay fetch, and the same replay object serves later provider reads.

The outer run failure/reporting, immutable raw CAS, call accounting, daily counter implementation, publication path, early mode, and historical replay mechanisms are unchanged. A free-gate STOP occurs before budget creation, so both FinMind data calls and `user_info` are zero and no daily counter write is possible.

## Tests and checks

Actually run:

- `node --check lecture/新手投資講座/industry-map/pipeline/run-live.mjs`
- `node --check lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs`
- `node --check lecture/新手投資講座/industry-map/pipeline/baseline-admission.mjs`
- Focused fake-fetch ingest/filings selection from `ingest.test.mjs`: 12/12 passed.
- `core.test.mjs` portion of the combined run: 68/68 passed.
- `git diff --check`: passed.

Attempted but environment-limited:

- Combined `core.test.mjs` + `ingest.test.mjs`: all non-publication checks shown before the publication cases passed; publication cases reached `browserGate` and stopped because the Playwright Chromium executable is absent. This is why the brief-forbidden full `npm run test:imap` browser suite was not run and why publication assertions cannot be reported green locally.

Not run:

- `npm run test:imap` (explicitly prohibited by the brief because it includes browser execution).
- Real HTTP/FinMind, native CI, VM, deployment, and merge (explicitly prohibited).

## Provider-dependent checks and v3.6 deferrals

Still after the budget boundary by design: provider row date/identity, price and adjusted-price endpoint availability, benchmarks, windows, returns, anchors comparing provider values with admitted official closes, and all provider-derived scoring/calculation work.

Explicitly deferred without implementation: cache retry reuse, benchmark URL changes, provider refresh/semantic validation, and automatic market migrations. The report is implementation evidence, not independent signoff.
