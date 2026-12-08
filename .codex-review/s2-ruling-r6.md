# S2 R6 build report

## Result

- Fixed all six R5 failures: declared action years are mandatory, effective
  dates must belong to the requested year, logical code/date duplicates fail
  closed, and the trusted ledger retains every action receipt used.
- Added bounded complete-CAS replay closure for membership/market changes while
  unchanged and name-only membership retains the zero-action plan.
- Preserved exact response bytes, URL, fetchedAt, hash, length and CAS identity.

## Commands and evidence

- `node --test lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs`
  — PASS, 98/98, 0 skipped/todo.
- `node --test lecture/新手投資講座/industry-map/pipeline/{core,data-tiers,market-migrations,s1-free-gates,s1-free-gates-compat,s2-stability,s2-regressions}.test.mjs` — PASS, 289/289, 0 skipped/todo.
- `node --test --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs` — PASS, 5/5.
- `node --check lecture/新手投資講座/industry-map/pipeline/{official-actions,official-universe,market-ingest,run-live}.mjs` — PASS.
- `git diff --check` — PASS.

## Intentionally not run

- No browser, aggregate npm, deployment, VM, production/staging, real FinMind,
  real Telegram, secrets, dispatch or merge operation was run.
