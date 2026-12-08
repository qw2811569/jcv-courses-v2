# S5 ruling5 WO-2 publish BUILD report

## Identity and authorized scope

- Exact input HEAD: `08eb2330bd6120b5342b30c241eb9e7fd23cc872`.
- BUILD only; this is not review epoch 1/3, 2/3, or 3/3.
- Edited only `pipeline/publish.mjs`, the new bounded publish compatibility test, and this report.
- The fixture dates `2026-10-12(Mon)` and `2026-10-23(Fri)` are synthetic/frozen inputs, not newly verified market facts.

## Runtime edit

The old-full validation caller now passes `snapshotCalendar(input.fullMarket, input.calendar)` to `validateMarket`. Its existing `expectedTradeDate`, representative/critical code lists, baseline, and evidence-root options are unchanged. The current `input.calendar` continues into early/full `assemble`; no helper, global calendar behavior, snapshot, scoring, research, pin, cap, monitor, or other caller changed.

## Evidence actually run

1. GREEN: `node --test lecture/新手投資講座/industry-map/pipeline/publish-calendar-compat.test.mjs`
   - 4 tests passed, 0 failed.
   - The positive uses the real `publish` consumer and fake official HTTP. It records exactly two official requests and zero FinMind requests, validates an immutable historical old-full, then receives the deliberate later `G-DATA-02: publication stopped` sentinel from an invalid current early close before staging/render/browser.
   - Regressions cover current full and current early calendar-hash enforcement, mismatched old-full hash, a closure not strictly future (`2026-10-23(Fri)`), baseline absence, filings status, approval bytes, and old-full byte immutability.
   - Admission-ledger missing-root/corrupt-CAS cases are not applicable to this finite synthetic old-full: it has no `officialContext`/admission lineage. No setup failure is labeled as a product negative.
2. RED against exact old `publish.mjs`: the positive test alone exited 1 at the real consumer's old-full validation with exact outer error `G-CAL-01: publication stopped`, rather than reaching the `G-DATA-02` downstream sentinel.
3. `git diff --check` passed.

## Explicitly UNRUN / limits

- Browser and full publish success are UNRUN; they remain CI/staging responsibilities.
- Full suite, `runLive`, staging/deployment, network, live FinMind, Telegram, secrets, dispatch, push, and merge are UNRUN.
- Dynamic full-to-early complete consumer coverage remains accepted UNRUN under ruling3.
- Existing negative receipts and old S5 NO2 are preserved.
- Known deployment STOP items remain disclosed and untouched: monitor20/pipeline40 reader/run/message and monitor package/import/UID/ACL/socket/state/rollback.
- Graph generation `2026-10-08(Thu)` target paths remain untracked/excluded; no graph completeness claim is made.

## Final answer (repeated)

### Summary

- Made the single old-full publish validation caller reconstruct the snapshot-compatible calendar while preserving every existing trust/lineage option and leaving current release assembly on the current calendar.
- Added bounded real-consumer tests proving GREEN reaches an exact later sentinel, old code is RED at `G-CAL-01`, current hash gates and closure direction remain closed, and old-full bytes plus baseline/filings/approval gates remain protected.
- Added this BUILD-only evidence report with exact HEAD, counts, limits, and UNRUN disclosures.

**Testing**

- ✅ `node --test lecture/新手投資講座/industry-map/pipeline/publish-calendar-compat.test.mjs` (4 passed, 0 failed)
- ✅ exact-old-source RED comparison command (expected exit 1; exact `G-CAL-01: publication stopped`)
- ✅ `git diff --check`
- ⚠️ browser/full publish success/full suite (UNRUN by ruling5 scope; CI/staging responsibility)
