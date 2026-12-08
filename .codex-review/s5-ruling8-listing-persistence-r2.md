# S5 ruling 8 listing persistence R2 BUILD

Date: 2026-10-25(Sun). Exact input HEAD: `6d3515a65f4a1844604a0df6e9b7743167958225`. This is a BUILD repair continuation, not PR23 acceptance, formal review, CI, release, or deployment evidence. PR23 remains `2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17`; incoming PR27 remains unintegrated. S5 remains NO0 with historical NO2.

## Conclusion

Ruling 8 option C remains implementable without a schema write. R2 closes the three independently reproduced defects: saved same-day validation reconstructs eligibility from the authenticated current `price-exception` profile receipt without requiring a new public lineage argument; duplicate price audits fail; and ingest recomputes and compares the controller's actual lineage binding before any provider request. No schema, raw-store, publish, official-universe, run-live, quota, retry-cache, score, research, monitor, or Pi-owned test file was changed.

## Exact producer and consumers

`admitOfficialMarket` remains the producer. It obtains the current profile through controlled CAS, resolves the listing transition, and seals exactly one existing-schema `events.items` item of kind `price-exception`. Its record contains `code`, `market`, `date`, `profile: {url, rawSha256}`, `officialRow`, and `transitionSha256`. On same-day retry the earlier controller baseline is used only during admission to derive the proof; no listing migration is emitted and consumed-count is unchanged.

`ingestMarket` is the sealed-admission consumer. Before constructing `fm` or issuing any provider request it recomputes:

```text
{
  marketBaselineSha256: sha256(canonicalJson(actual baselineLineage.marketBaseline)),
  evidenceRoot: actual baselineLineage.evidenceRoot,
  calendarSha256: actual baselineLineage.marketBaseline.calendarSha256
}
```

It requires exact equality with the sealed `admitted.baselineLineageBinding`. Thus an opaque admitted value cannot authorize changed controller baseline content/root/calendar. The existing admission digest and ledger/CAS verification remain intact.

`validateMarket` is the saved/fresh/assemble consumer. After authenticating the current proof as a member of the controller-selected ledger and reading its exact CAS bytes, it parses `record.officialRow` from those bytes and derives the listing for exactly `expectedTradeDate`. This is the ruling-C pure function of current sealed profile bytes plus trade date. It does not need a separately persisted eligibility field or `baselineLineage` on the existing saved consumer call. It also requires unique `(code,date)` price proofs, so a duplicate cannot satisfy the audit.

## Canonical transition hash reconciliation

`transitionSha256` is the hash of the canonical listing receipt projected from the **current** authenticated profile receipt. The receipt includes current source identity (`url`, `rawSha256`, `sourceBytes`, `fetchedAt`, and controlled provenance/context when present), so a same-day retry with changed current profile bytes correctly produces a different receipt hash. The semantic transition remains the same `(code, listing date, market, native row semantics)` and is not reissued as a universe migration; hash equality with the first run is not that semantic identity.

The existing Pi suffix assertion `prior canonical transition linked, not re-issued` expects the first run's whole-receipt hash inside the retry proof. That expectation conflicts with the frozen requirement to authenticate and project the current sealed bytes. R2 does not manufacture old bytes, retain a stale proof, drop the assertion, or edit the Pi-owned test. The fixture must be reconciled by asserting current receipt projection separately from zero new migrations and stable semantic transition. The original mismatch remains visible negative evidence in the bounded result below.

## Bounded checks and status

- Syntax and whitespace checks pass.
- The exact temporary root reproducers supplied by the coordinator pass 2/2 after a same-consumer positive: saved same-day validation passes and changed controller lineage rejects with zero provider calls. The temporary probe file was removed.
- The existing focused first-full TWSE/TPEx and duplicate-audit tests pass 3/3.
- The two existing same-day retry cases reach only the documented stale whole-receipt-hash assertion and fail 2/2; this is the explicit fixture reconciliation above, not hidden or treated as a product requirement.
- Full `ingest.test.mjs`, aggregate S1/S2/S3, dedicated CI, same-HEAD Pi review, dynamic full-to-early acceptance, browsers, external transports, VM/staging/production, both monitor deployments, true Telegram/phone-within-one-hour, and ten-trading-day observation are UNRUN/STOP. No external data, secrets, installation, or deployment was used.

Final conclusion: C remains the default and no schema exception is requested. Limited B remains only the existing internal controller lineage pass and admission-digest binding. Ordinary stocks and transfers receive no exception because current official profile bytes must derive a listing whose effective date is exactly the target trade date.
