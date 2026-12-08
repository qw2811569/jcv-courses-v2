# S1 free-gates compatibility repair

## Intake and scope

- Exact requested base: `d64ca9b096fbc220b88355e1f4d90233ab1c3959`.
- Observed starting branch/HEAD: `work` at `d64ca9b096fbc220b88355e1f4d90233ab1c3959`.
- Source change: `lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs`.
- Focused compatibility test: `lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs`.
- No browser, deployment, publication, external fetch, FinMind call, Telegram, secret, research, score, quota, retry-cache, benchmark-URL, or provider-refresh work was performed.

## Starting-HEAD regression receipt

The coordinator-provided temporary root reproducer was RED at the exact starting HEAD (it was not added to `ingest.test.mjs`, per scope):

```text
✖ root scope2 noncritical sampled stock null preserves original ingest success (418.048589ms)
ℹ tests 1
ℹ pass 0
ℹ fail 1
Error [GateError]: G-CAL-01: official market empty/partial
    at admitOfficialMarket (.../pipeline/market-ingest.mjs:125:33)
```

## Repair

- Removed the unintended all-profile positive official-close predicate. Official daily tables must still be nonempty, and every critical identity must still have a positive official close. Noncritical missing closes remain `null` and are decided by the existing consumer validation, including the unchanged 95% coverage gate.
- Validated a market baseline before any dereference or fetch, rejected future baselines, and allowed `baseline.tradeDate === tradeDate`. Event evidence bounds remain strictly later than the baseline date.
- Moved direct `ingestMarket` official admission and deterministic anchor sample construction ahead of the first metered provider call. The admitted sample is reused downstream.
- Added free official-profile identity checks before provider work. Official fetch receipts/hashes and the single-fetch orchestrator path are preserved.

## GREEN receipts

```text
$ node --test lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs
# tests 2
# pass 2
# fail 0
```

The focused test proves the original noncritical sampled-null case completes with `stock.close === null`, `anchor.officialClose === null`, and `anchor.match === true`. It also proves a same-day baseline passes free admission and reaches exactly the first fake provider sentinel.

```text
$ node --test --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs
# tests 5
# pass 5
# fail 0
```

```text
$ node --test lecture/新手投資講座/industry-map/pipeline/core.test.mjs lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs
# tests 89
# pass 89
# fail 0
```

## Limitations

- These are local synthetic/fake-fetch checks only. No external data was requested and no publication path was exercised.
- This implementation report is not independent review, Pi signoff, formal R1, deployment approval, or publication approval.
