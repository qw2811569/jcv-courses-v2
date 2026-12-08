# S2 ORIGINAL LINE BUILD follow-up r3

Date: 2026-10-23(Fri)
Input HEAD: `8d1a62e74222d14166b3db8616b8cdb01d1119b8`

## Ruling

**BUILD PASS for the coordinator's 31-case S2 regression packet; not a formal S2 sign-off.**

The admission boundary now binds the complete baseline, calendar, validation policy,
official profiles/closes, sample, raw-hash bindings, migration receipts, and exact
source receipt membership into a persisted admission digest. `ingestMarket` reopens
every admitted source from the selected absolute CAS root before the first FinMind
request. JSON-cloned logical receipts are compared by canonical value rather than JS
object identity. A stripped context and all tested mutations stop with `G-DATA-03`
before provider transport.

Profile-dated IPOs and confirmed TWSE `櫃轉市` rows complete the real direct-ingest
path. Live semantic failures read the actual action transport and remain free, typed,
and persistent. TWSE delisting ROC dates are parsed as ROC dates.

## Receipts

- `node --test lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs`:
  **31/31 pass**, 0 fail, 0 skipped/todo.
- `node --test --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs`:
  **5/5 pass**, 0 fail, 0 skipped/todo.
- Focused core/data-tiers/migrations/S1/compat/S2 command: **188/191 pass**.
  The three old S1 transition cases assert that no action URL is requested. That
  fixture expectation conflicts with the S2 requirement to read confirmed action
  transport for removals/transfers; the failures are fixture API dependencies, not
  hidden as product passes. `pipeline/s2-regressions.test.mjs` is Pi-owned and was
  not edited.
- `git diff --check`: pass.

## Remaining limitations / no overclaim

- TPEx delisting paging is still limited to a complete single initial response; the
  newly documented initial/top-level next-page contract and ALL/year closure are not
  yet implemented. Therefore this report does **not** claim complete bidirectional
  delisting replay closure or formal S2 acceptance.
- No external market numbers were fetched or published in this repair. All exercised
  transports were synthetic and exact-URL controlled.
- No browser, deployment, staging, production, Telegram, secrets, or real FinMind
  data path was used.
