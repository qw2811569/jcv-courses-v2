# S5 ruling 8 listing persistence BUILD

Date: 2026-10-24(Sat). Candidate base: `2e5c0d9041d7e8d5a80b1158a1eff775ddf9ca17`.

## Conclusion

Implemented ruling 8 option C and the narrowly authorized part of B. No market schema, raw-store, publish, quota, retry-cache, or test file was changed. First-day price eligibility is recomputed from the current admitted official profile receipt and `tradeDate`; the snapshot stores only the existing `events.items` `price-exception` audit event, not a separate eligibility conclusion. Ordinary stocks and market transfers cannot produce this event because its producer accepts only a canonical `listing` receipt whose effective date is the current trade date.

## Exact ephemeral proof and digest preimage

The canonical `price-exception` event retains the admitted profile receipt identity (`url`, `rawSha256`, `sourceBytes`, `fetchedAt`, provenance/context where present). Its `record` is:

```text
{
  code, market, date,
  profile: { url, rawSha256 },
  transitionSha256: sha256(canonicalJson(canonicalListingReceipt)),
  officialRow
}
```

`officialRow` is the native row found in the exact profile `sourceBytes`. Validation deliberately reads `record.officialRow`; it never treats the wrapper record as a native official row. The event source must be a member of the controller-selected admission ledger and its bytes must match the controller CAS. A URL or hash by itself is therefore not authority.

The admission digest retains all prior fields and adds exactly:

```text
baselineLineageBinding: {
  marketBaselineSha256: sha256(canonicalJson(fullMarketLineage.marketBaseline)),
  evidenceRoot: fullMarketLineage.evidenceRoot,
  calendarSha256: fullMarketLineage.marketBaseline.calendarSha256
}
```

There is no null-root or null-baseline authorization. The binding is made before quota/user-info/FinMind work and is checked again when `ingestMarket` recomputes the admission digest.

## Deterministic reconstruction and producer/consumer contract

On the first addition, `resolveOfficialUniverseChanges` remains the sole producer of the canonical listing transition. Admission projects that transition to a `price-exception` only when its effective date equals `tradeDate`; it does not create another universe transition. `validateMarket` reconstructs the listing receipt from the admitted profile bytes and checks the exact transition hash and exact event projection.

On a same-day retry, the current same-day snapshot remains the migration baseline, so its resolver emits no universe delta. The internally supplied `fullMarketLineage.marketBaseline` is the controller-selected earlier snapshot. Admission uses it only to deterministically reconstruct the listing proof from the current admitted profile bytes. Only the derived `price-exception` enters the new event list; the reconstructed listing is not persisted or counted as a transition. Validation repeats the same derivation, requires the earlier baseline not to contain the code, requires its date to precede `tradeDate`, and requires the lineage evidence root to equal the active controller evidence root.

Saved JSON and fresh-process validation use the snapshot event, controller `fullMarketLineage`, the existing `officialContext`, the admission ledger, and content-addressed stored receipt bytes. The consumer authenticates membership and bytes before reconstructing the transition. Snapshot calendar semantics are retained through the lineage snapshot's existing `calendarSha256`, while `run-live.mjs` continues to call `snapshotCalendar` for old saved full snapshots.

The unique migration/consumed-count gate still counts only `listing`, `delisting`, and `market-transfer`. A price proof neither satisfies nor duplicates that gate. A transfer cannot qualify because reconstruction asks specifically for a `listing` from a baseline in which the code is absent; an ordinary existing stock has no such transition. Missing lineage, evidence root, ledger membership, CAS bytes, exact native row, URL, hash, date, code, market, or transition hash fails closed.

## Files and checks

- Runtime: `pipeline/market-ingest.mjs`.
- Finite proof helper: `pipeline/market-migrations.mjs`.
- Authorized internal controller pass only: `pipeline/run-live.mjs`.
- Tests are owned by Pi and were not edited. No external data, credentials, browser, VM, staging, production, dispatch, or deployment was used.
- Worker checks: syntax checks and `git diff --check` passed; the focused offline `market-migrations.test.mjs` passed 16/16. These are BUILD self-checks, not coordinator acceptance. The requested Pi regression additions, full focused CI, dynamic full-to-early, true transport/phone/within-one-hour, ten-trading-day observation, and both monitor deployments remain UNRUN/STOP as previously recorded.

Final conclusion: option C is implementable without a schema change. Limited B is used only to pass the controller's existing `fullMarketLineage` internally and to seal `baselineLineageBinding`; no broader interface or fallback authority was added.
