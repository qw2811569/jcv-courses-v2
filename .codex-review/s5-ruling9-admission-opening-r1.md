# S5 ruling 9 admission opening — runtime build R1

## Scope and base

- Base HEAD verified as `86380ad2c34694d8225bad17960c350afaa1021d` on local `work` (no-origin workflow).
- Runtime changes are limited to `market-ingest.mjs` and `raw-store.mjs`; this report is the mandatory build receipt.
- No network, browser, FinMind, Telegram, staging, production, deploy, merge, or full-suite execution was performed.

## Implementation findings

1. The producer now constructs one JSON-normalized admission preimage with exactly the prior digest fields and shapes. Its SHA-256 remains `sha256(canonicalJson(P))`, and `P` is passed into `recordOfficialAdmission` before the immutable context record is sealed.
2. New ledger records include `admissionPreimage`. The writer requires an opening and rejects it when its canonical hash differs from `admissionSha256`; the reader likewise returns no trusted record for a present mismatched opening. `contextRef` remains the hash of the complete record, so the new opening is covered by the immutable ledger identity. Physical-root and source receipt checks remain in place.
3. The saved validator requires the authenticated opening before authorizing a price exception. It verifies date/calendar/policy, baseline identity (without treating prior baseline events as current authorization), lineage-binding structure, source membership, raw hashes, sample, current profile mapping, official anchor closes, and exact/unique membership of the price-exception event in `P.resolvedEvents`.
4. Native proof is recomputed against current profile CAS bytes and `2026-10-12(Mon)` or `2026-10-13(Tue)` trade date as applicable. A transfer still cannot claim an IPO exception. Duplicate proof and mismatched context/root/source/profile/date fail closed with typed `G-DATA-03`/`G-DATA-05` gates.
5. Legacy ledger records remain byte-for-byte untouched and readable for ordinary paths, but their missing opening cannot populate the authenticated price-exception set; therefore they cannot grant a new over-10% price exemption. There is no migration, replay, or live rebuild.

## Finite test receipt

Each authorized filter was run separately against `s2-regressions.test.mjs`; no aggregate suite was run.

- `^root ruling8 same-day transfer forged price audit`: 2 PASS (TWSE/TPEx).
- `^root ruling8 forged ordinary price audit`: 2 PASS (TWSE/TPEx).
- `^ruling8 listing persistence first full`: 2 PASS (TWSE/TPEx).
- `^ruling8 listing persistence same-day retry`: 2 PASS (TWSE/TPEx).
- `^ruling8 listing persistence retry authority .+ / prior proof `: 2 PASS (TWSE/TPEx).

The first attempt of the prior-proof filter exposed an over-strong comparison to caller baseline event bytes and failed 2 cases. That comparison was corrected to the existing `baselineIdentity`, as prior baseline events must neither authorize nor revoke the current proof; the exact filter was rerun and passed 2/2. This superseded development attempt is not represented as a product PASS.

## Preserved limitations

- Aggregate/full suite, new formal Pi review, and native CI are UNRUN.
- Dynamic full-to-early accepted flow, true Telegram, phone delivery within one hour, and ten trading days remain UNRUN/not validated.
- The two monitor deployment STOPs remain in force.
- This is a bounded BUILD receipt, not formal acceptance and not an exhaustive correctness claim.
