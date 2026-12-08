# P4 S2 aligned corrective build R1

- Subject base: `b6db146b7c3a097e27b6631a0014729ba961b064`
- Scope: bounded corrections for formal findings B1–B6; no research, scoring, quota, deployment, browser, notification, or provider-live changes.

## Corrections

1. Persisted migration receipts must now match an exact source tuple in the trusted admission ledger and the exact bytes reopened from controlled CAS. Headerless TPEx continuation metadata is checked against the admitted initial page header.
2. Context-free legacy transfer validation now accepts only the exact reviewed pinned receipt; a self-asserted `controlled-cas/v1` receipt cannot enter the legacy path.
3. Full snapshots retain their original `marketBaseline`/`evidenceRoot` lineage through saved full and critical-early inputs. Both the early controller and publish recheck pass that lineage to `validateMarket`.
4. The shared dependency classifier receives `tradeDate` and selects the 8908 shortcut only when the exact pin falls inside `(baselineDate, tradeDate]`; the resolver also rejects a null pin before returning events.
5. Profile ingestion preserves the trusted official full name separately from the abbreviation. TPEx delisting uses that official identity while retaining exact code/date/market checks.
6. Forward-transfer resolution checks relevant same-code destination evidence across kinds before choosing the requested kind; conflicting effective dates stop while same-day profile corroboration remains valid.

## Commands and results

PASS (325/325):

```sh
node --test --test-concurrency=1 lecture/新手投資講座/industry-map/pipeline/core.test.mjs lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs lecture/新手投資講座/industry-map/pipeline/s2-stability.test.mjs lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs
```

PASS (5/5):

```sh
node --test --test-concurrency=1 --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs
```

PASS:

```sh
node --check lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs && node --check lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs && node --check lecture/新手投資講座/industry-map/pipeline/official-universe.mjs && node --check lecture/新手投資講座/industry-map/pipeline/run-live.mjs && node --check lecture/新手投資講座/industry-map/pipeline/publish.mjs
git diff --check
```

UNRUN by brief restriction: `npm run test:imap`, full ingest suite, browser tests, real FinMind, VM/production/staging/deploy, Telegram/notifications, secrets, dispatch, merge.
