# IMAP S2 R7 build ruling

Date: 2026-10-23(Fri)
Base: `3e1073b5259cbccf79ec26447a1804310d519791`
Formal review: **NO (0/3)**

## Scope and ruling

This build makes the replay planner and the live resolver use one dependency classification for official universe changes. A profile-only IPO does not request unrelated action feeds, while removals and non-pinned market transfers do. The existing exact 8908 TPEx-to-TWSE pinned migration remains the only pinned exception.

Explicit historical replay now stops with typed `G-DATA-03` when a dependency-classified action root or discovered TPEx page is absent from the controlled CAS. It does so before selecting the ordinary live official transport. Ordinary live execution still receives an incomplete replay plan and may refresh the required official sources before any FinMind request.

No scoring, quota, publishing, workflow, research, provider-refresh, benchmark URL, or general partial-retry behavior changed. The Pi-owned `pipeline/s2-regressions.test.mjs` was not edited.

## Evidence run

- `node --test --test-concurrency=1 lecture/新手投資講座/industry-map/pipeline/core.test.mjs lecture/新手投資講座/industry-map/pipeline/data-tiers.test.mjs lecture/新手投資講座/industry-map/pipeline/market-migrations.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates.test.mjs lecture/新手投資講座/industry-map/pipeline/s1-free-gates-compat.test.mjs lecture/新手投資講座/industry-map/pipeline/s2-stability.test.mjs lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs`
  - PASS: 321 tests, 321 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo.
  - Includes all six R6 incomplete-action-CAS cases, including the three formerly missing-CAS failures.
- `node --test --test-concurrency=1 --test-name-pattern='FinMind live adapter contract|ingest failure' lecture/新手投資講座/industry-map/pipeline/ingest.test.mjs`
  - PASS: 5 tests, 5 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo.
- `node --check lecture/新手投資講座/industry-map/pipeline/official-universe.mjs`
  - PASS.
- `node --check lecture/新手投資講座/industry-map/pipeline/run-live.mjs`
  - PASS.
- `git diff --check`
  - PASS.

## Intentionally not run

Per the task boundary, no aggregate suite, browser suite, full-ingest suite, VM, production, staging, deploy, real FinMind, Telegram, secrets, dispatch, or merge command was run.

## Review state

This is build evidence only. Formal S2 review remains **NO 0/3**; this report does not claim reviewer approval or coordinator evidence.
