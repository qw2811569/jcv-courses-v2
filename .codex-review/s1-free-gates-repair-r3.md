# S1 free-gates repair r3 (source scope)

## Checkout and scope

- Verified starting `HEAD`: `aa4ff8f5bd315cc3fadd5e50ffc55778b0198bdc`.
- Cloud checkout branch is `work` (the brief notes that a cloud checkout name without `origin` is normal).
- Source-only changes are limited to `run-live.mjs`, `baseline-admission.mjs`, `market-ingest.mjs`, and `filings.mjs`; `calculateDirections` is byte-identical and no test was edited.
- This is a BUILD-regression repair report, **not** a formal scope-2 review or signoff. Formal scope-2 remains `NO 0/3` as supplied by the coordinator.

## Repairs

1. Outer `runLive` failures now explicitly persist both `finmind.actualCalls: 0` and `finmindCalls: 0`. Evaluation-date parsing/calendar failures are typed `G-CAL-01`, while the existing `runDate` `G-ENG-02` contract remains unchanged.
2. An active `critical-early` baseline must carry a civil, non-future `imap.market/v1` `fullMarket` lineage before credential loading, cache preparation, quota preflight, or any metered provider work; failure is `G-PROV-01`.
3. Invalid civil ROC filing source dates are converted at admission to `G-DATA-01` rather than escaping as an untyped runtime error.
4. Official profile identity admission now requires the raw downstream `industry` field to be a string. Numeric raw industry remains numeric and is rejected as `G-DATA-03`; it is not normalized merely to pass admission.

## Focused fake-test receipts

- `node --test --test-name-pattern='S1 real runLive calendar|S1 real runLive local rule/approval|S1 real runLive filings admission: invalid civil source date|S1 real runLive early baseline without fullMarket|S1 official identity admission preserves string profile fields' lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs`
  - 12 selected: 11 PASS, 1 FAIL.
  - The remaining failure is the known Pi-owned obsolete numeric-industry normalization test at line 469: the repaired source correctly throws `G-DATA-03`, while that test still expects numeric `1` to be admitted/returned as string `'1'`. No test file was changed here.
- `node --test lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs`
  - 2 PASS, 0 FAIL.
- `node --test lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs`
  - 24 PASS, 5 FAIL. The five full-publish fixtures stop with the existing opaque `IMAP_RUNTIME_ERROR`; focused admission and failure-path cases pass. This broader command was not used to weaken source gates, and no fixture/test was edited.
- `git diff --check`
  - PASS.

## Limitations

- Per brief, no browser suite, `test:imap`, all-ingest aggregate, real HTTP, FinMind, Telegram, deploy, publish, VM, secrets, or quota-changing operation was run.
- The unrelated-parent setup defect was not repaired here because its test fixture is owned by Pi; the product parent requirement was not relaxed.
- No external market/time-series data was queried.
