# S5 Ruling 8 R3 — WO-LISTING-PERSISTENCE repair report

Date: 2026-10-24(Sat) UTC. BUILD/advisory only; this is not formal Pi review, CI, release, or deployment acceptance. S5 remains formal NO0 / historical NO2. Input HEAD was exactly `97f38de7f38c80930641581a821dbfa5d9e292df`; PR23 remains `2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17`, and PR27 `9138b82c3ed81d5614b67a419f920c18438b4c31` remains unintegrated.

## Findings and producer/consumer repair

The two reported failures are saved-consumer authentication defects, not producer-only defects.

1. `validateMarket` now requires every `price-exception` receipt hash to equal `snapshot.source.rawSha256['universe-'+stock.market]`. The receipt must still independently be a member of the controller-selected admission ledger and resolve to the exact CAS bytes. Thus a URL/hash cannot select itself, and mutating only the snapshot universe mapping is rejected.
2. `validateMarket` now rejects a `price-exception` for any code which has a `market-transfer` event. A current official profile row's destination-market entry date is insufficient to turn a transfer into an IPO exemption. This check is at the saved/fresh/assemble consumer boundary; it does not rely on the producer continuing to omit the proof.
3. The existing C derivation remains unchanged: the canonical proof is reconstructed from the CURRENT admitted profile bytes and `tradeDate`, with `record.officialRow`; no eligibility field, schema write, transition, migration, fallback, raw-store change, publish change, or public caller argument was added. Existing same-day replay remains valid and consumes zero migrations.
4. The prior-proof two-case expectation is not implemented. Its mutation changes only irrelevant immediate-baseline proof bytes while CURRENT sealed source/proof/digest remain unchanged. Requiring it would make stale evidence authorize current eligibility and contradict C. Existing stronger current-authority cases remain: CURRENT admitted source mutation and copied old transition hash reject, while the current authenticated bytes reconstruct the standalone canonical receipt.

## Bounded checks (fake/frozen transports only)

- `node --check lecture/新手投資講座/industry-map/pipeline/market-ingest.mjs` — PASS.
- `node --test --test-name-pattern='^(root ruling8 saved same-day consumer|ruling8 listing persistence transfer no exception)' lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs` — PASS 4/4: both-market saved same-day consumers and both-direction producer transfer controls.
- The intake's exact forged-transfer saved-consumer reproducer and universe-source single-mutation reproducer are retained as the negative specifications. They were not appended to the Pi-owned test file in this Cloud repair, per the ownership/byte-guard constraint; dedicated Pi attachment and same-HEAD CI are UNRUN.
- Previously reported native lifecycle 16/16 and root 10/10 results are preserved as intake evidence, not rerun or newly claimed here.

## Explicitly UNRUN / STOP retained

No aggregate/full ingest suite, browser, external FinMind/web API, `user_info`, Telegram, network data, secret, install, VM/GCP, staging/prod, deploy, dispatch, or merge was used. Complete dynamic-full-to-early successful publication remains UNRUN. Real Telegram/phone-within-one-hour/ten-trading-day/staging/prod acceptance remains pending. Both monitor deployment STOPs (daily20/pipeline40 reader/run/message and independent package/import/UID/group/ACL/socket/state/rollback) remain in force. GraphVerify generation remains 2026-10-08 with five target paths missing/not tracked; exact Git/source fallback only, with no graph-exhaustiveness claim.

## Original negative anchors

Before this repair, both `root ruling8 forged transfer price audit TWSE 2026-10-13(Tue)` and `... TPEx ...` failed with `Missing expected exception (r8PriceProofGate)`. Both `root ruling8 snapshot universe source hash TWSE 2026-10-12(Mon)` and `... TPEx ...` failed with the same missing-exception symptom. The two prior-proof cases also failed with `Missing expected exception (gate03)`; those last two are intentionally classified as contract reconciliation, not accepted product defects, for the C reason above.
