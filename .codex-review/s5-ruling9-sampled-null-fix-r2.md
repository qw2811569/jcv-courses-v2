# S5 ruling9 sampled-null opening repair R2 — owner handoff, not acceptance

## Scope and exact semantics

- Parent HEAD was `77b020b13caf13e189936d38022ffb0377a519f0`. This bounded repair changes only `pipeline/market-ingest.mjs` plus this handoff report; Pi-owned tests were not edited.
- The opening anchor binding now has two explicit branches. A stock with a positive valid close still requires a same-code member in the sealed official selection, that sealed operand must itself be a valid positive close, and its decimal value must exactly equal the already validated anchor official close.
- A null stock close is accepted at this opening gate only when the stock is non-critical, the stock and both anchor close fields are null, the anchor reason is exactly `no_actual_end_close`, and the code is absent from the sealed official selection for that stock's market.
- The null branch therefore does not accept a sealed positive value falsely represented as null. It also does not turn retained zero, rounded-zero, overflow/non-finite values, critical/peer nulls, or arbitrary null shapes into missing official data.

## Typed gate order and unchanged boundaries

Before this opening check, the existing validator still establishes the stock close policy (`G-DATA-02`), daily-change reason policy (`G-DATA-05`), deterministic non-empty sample identity and stock/anchor null-or-positive correspondence (`G-DATA-04`). It then authenticates the baseline/context/evidence root and immutable admission ledger and checks the opening's trade date, calendar, policy, baseline, sources, raw selection, sample, and current profiles (`G-DATA-03`). The repaired check remains a final `G-DATA-03: official admission opening close mismatch` binding against the sealed official selection.

No 95% coverage threshold, critical policy, `G-DATA-04` validation, admission preimage shape/digest/normalization, raw-store record, source/root/context/baseline binding, canonical proof, public argument, schema, or consumer contract changed. There is no general skip for null anchors and no unrelated refactor.

## Consumer expectations

After Pi appends its owned regressions and root performs bounded synthetic acceptance, each legitimate sampled-null fixture (official missing row and official null cell) is expected to complete all four existing consumers: direct validation, JSON loader, fresh OS Node, and assemble. A forged snapshot that claims null while the sealed official selection contains a positive member is expected to fail each consumer with typed `G-DATA-03`; the positive-close binding and rounded-zero free gate must remain enforced.

## Execution and outstanding gates

- The requested synthetic/runtime tests, four-consumer checks, and aggregate/browser suites are **UNRUN by this owner**. Test registration/presence is not inferred from that status. Pi owns the append-only `s2-regressions.test.mjs` work; root owns bounded synthetic acceptance, patch intake, and push.
- CI run `40135972154` received a shutdown signal during the full suite and is **not green**; no cause is claimed and no CI/environment change was made. This new HEAD requires its own formal Pi review and native CI later.
- PR23 and PR27 remain unchanged and pending pure merge. Both monitor deployment STOPs remain. Complete dynamic full-to-early accepted flow, real Telegram, phone within one hour, and ten trading days remain UNRUN/unverified.
- No production, staging, VM, deployment, merge, push, install, browser, real FinMind/network, Telegram, secret, research, scoring, quota, cache, schema, or public-API operation was performed as part of this repair.
