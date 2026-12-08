# S5 Ruling 9 free-profile wrong-code diagnostic R2

## Disposition

**STOP_NEEDS_CLAUDE.** This is diagnostic advice only, not a formal Pi/signature and not a new model review. The reviewed exact HEAD is `77b020b13caf13e189936d38022ffb0377a519f0` on the supplied branch context. S5 formal NO1/3 and historical NO2 remain unchanged.

The two native failures are genuine assertion failures, but the `wrong code` mutation does **not** create an observable contradiction in the inputs admitted by the current runtime. It replaces the identity in the authoritative current profile row consistently enough to describe a different same-day listing. There is no approved, independent expected-code binding available to reject that description before the provider call. Therefore I do not recommend adding a runtime gate merely to make these two assertions green.

All tests in this diagnostic are **UNRUN**. I performed static source tracing only; I did not use network/browser/VM/deploy, FinMind, Telegram, secrets, schema changes, cache/quota operations, or modify source/tests.

## Exact producer → consumer → value trace

The trace is identical for TWSE and TPEx apart from native field names and endpoint.

1. `r8Fixture(market)` selects a non-critical synthetic `90xx` stock from `approvedInput().market.stocks`. It removes that stock from the `2026-10-08(Thu)` baseline, reindexes the baseline, builds current official documents from the complete `2026-10-12(Mon)` input, and sets the selected profile row's listing date to `20261012` (`上市日期` for TWSE, `DateOfListing` for TPEx). Thus the positive fixture is a current-profile addition relative to the baseline.
2. `officialBodies(input)` independently creates two same-market tables from the same fixture stock list: a daily-close table containing `[row.code, row.name, row.close, …]`, and a profile table containing the native identity/name/industry fields. This is test construction, not an asserted runtime relationship between the tables.
3. Lines 2292–2296 obtain the selected native profile row and change **only its profile identity field** from its original `90xx` value to `9999`. The daily-close table is not changed. The old baseline already omitted the original `90xx` stock. No baseline row says that this native row must retain the original code.
4. `admitOfficialMarket` parses daily closes first. `parseOfficialCloses` therefore retains the positive close under the original `90xx` key. It then parses the mutated profile bytes and produces a canonical profile `{ code: '9999', name: <unchanged selected name>, officialName: <same fallback name>, market, industryCode: '01', industry: '01' }`. The original `90xx` profile ceases to exist; this is not a second alias for the same row.
5. The profile gates accept `9999`: it is four digits; names and industry fields remain valid; it is unique across the fixture universe; and both markets remain represented. `anchorCodes` is explicitly produced from this newly parsed official profile universe, so sampling cannot provide an earlier expected identity.
6. The sampled-close loop is conditional: it validates a close only when `official[row.market].has(code)`. Therefore a sampled `9999` with no close is allowed, while the orphan original-`90xx` close is never rejected. This is intentional compatibility with ordinary legitimate profile members whose official close row/cell is absent. The critical loop is stricter, but the fixture deliberately chose a non-critical stock, so `9999` is not required to have a close.
7. `resolveOfficialUniverseChanges` compares the baseline profile identity map with the current profile identity map. It sees `9999` as an addition. For additions, it calls `findOfficialMigration` with the current row's values: `code: '9999'`, unchanged name, current market, baseline date `2026-10-08`, and trade date `2026-10-12`.
8. The authenticated current profile bytes are included among the migration sources. `profileRows` parses the very same mutated native row as a listing event with `code: '9999'`, date `2026-10-12`, unchanged name, target market, and that mutated row as `officialRow`. `findOfficialMigration` consequently finds an exact match. No independent source in this path asserts that the row should instead be the removed fixture code.
9. Admission then derives a price exception from that canonical `9999` listing and seals the mutated profile, event, official maps, sample, source bytes/hashes, and baseline into the admission opening/ledger. All internal bindings agree on `9999`; hence `admitOfficialMarket` returns normally and the test's `failure` remains `undefined`.

For TWSE, fetched action sources do not rescue this fixture: the profile itself is sufficient to prove the synthetic addition, and the test transport's action documents do not introduce a contradictory announcement for the original selected code. For TPEx, the same profile row is likewise the listing producer; the delisting/action feeds do not independently bind this new listing to the old fixture identity. The code must not invent a candidate universe from FinMind, and fixture `input.market` is not an approved canonical runtime authority.

## Why this is not an official-close/profile contradiction

After the mutation, the two official tables contain an unmatched pair: a profile for `9999` without a close, and a close for the old `90xx` code without a profile. That shape alone cannot prove that `9999` is a typo:

* Existing policy deliberately allows an ordinary, non-critical profile constituent to have no official close row/cell. Prior S1 and the separately assigned Pi F1 repair require preserving that behavior; requiring 100% close coverage would be a regression.
* The reverse direction is also not established as a universal invariant. A daily-quote constituent need not necessarily be in the current profile universe (the brief specifically requires accounting for such lifecycle cases as delisting). No source-backed rule in the inspected code establishes that every close-table code must have a current profile.
* Name equality cannot safely manufacture the missing identity binding. Names can change, need not be unique, and the runtime's transition matcher treats the current authoritative profile name as the candidate's name.

Accordingly, adding `profiles.every(p => official[p.market].has(p.code))`, rejecting every orphan close, or requiring the new listing's same-day close would incorrectly turn allowed missing-row/null-cell cases into `G-DATA-03`. It would also conflate coverage policy with identity proof.

## Required distinction

### Wrong code in an already bound proof — must reject

Once admission has sealed a canonical listing whose event code is independently bound to its authenticated native `officialRow`, changing only `proof.record.officialRow` (or only the outer event code) creates a contradiction. Existing saved/sealed proof checks compare source membership, native row reconstruction, transition hash, admission digest, and event identity; those mutations belong to the existing negative-proof family and must remain rejected with `G-DATA-03` before provider use where applicable.

### Coherent official profile code change — current case

Changing the native current profile code *before admission* also changes the canonical profile universe, the derived addition key, the profile-derived listing event, its native row, and its price proof. With no independent expected-code source, `9999` is observationally equivalent to a legitimate different new listing. Calling this `WRONG CODE IN PROOF` would assume precisely the unapproved binding that the runtime lacks.

### Missing profile row

A missing current profile row is a different operation again. If the baseline contains it, removal needs a qualifying official removal event. In this R8 fixture the selected stock was intentionally absent from the baseline, so deleting its current profile row creates neither a new listing nor an unexplained removal. A close row alone is not currently defined as universe authority.

## Smallest owner work order

### Decision owner and dependency

Claude/spec owner must decide whether the intended assertion is (A) a proof-integrity assertion or (B) a new pre-provider cross-source identity contract. This diagnostic must not choose B implicitly. The sampled-null-opening owner can work independently; no source overlap is required from this report.

### Preferred smallest fixture correction if intent is A

1. Preserve the current native profile row and its original code through genuine admission.
2. Mutate only one already-bound identity leaf in the admitted/sealed listing or price-exception proof (native row code versus outer `event.code`/`record.code`), without recomputing the admission opening or source bytes.
3. Assert typed `GateError / G-DATA-03` before any provider request.
4. Run both TWSE and TPEx negatives plus the corresponding untouched positives and saved/direct consumers.

This is the smallest way to test “wrong code in proof,” but it is **not** the present “free profile gate before admission” assertion. Claude must explicitly approve changing/reclassifying the test; this report does not relax it automatically.

### Smallest new independent binding if intent is B

Supply an authenticated, independently produced listing identity for the candidate and require the profile-derived event to agree with it. It must come from an already approved official source/closure and bind at least code, effective date, and market (plus name only if the source semantics justify it). A fixture-only expectation derived from `input.market`, FinMind, the mutated profile itself, or the daily-close table is not independent.

TWSE may be able to exercise such a contract by including a coherent `TWSE_NEW_LISTING_URL` row for the original code/date and then mutating only the profile code, but the runtime currently treats sources as candidates rather than requiring cross-source corroboration for every listing. TPEx has no demonstrated equivalent independent new-listing identity in the inspected interfaces. A symmetric public argument, schema field, earlier-absence proof, or new official endpoint would be a new contract and is **not approved**. Claude must specify the authority and symmetry before owner implementation.

### Files if Claude approves a contract

Potential implementation remains bounded to `pipeline/market-ingest.mjs`, `pipeline/official-universe.mjs`, and/or `pipeline/market-migrations.mjs`, with focused cases appended to `pipeline/s2-regressions.test.mjs`; however, no file should change until the authority/interface ambiguity above is resolved. Do not modify immutable test prefixes, research rules, schemas, public args, or the independent Pi F1 fix.

### Positive/negative acceptance matrix

* Positive: untouched TWSE and TPEx same-day listing admission, direct ingest, JSON reload/fresh Node/assemble consumers.
* Positive: ordinary non-critical official-close missing row and null cell remain admitted and can produce the existing reasoned null; no 100% close requirement.
* Negative: a single mutation inside an already sealed proof rejects `G-DATA-03` before provider.
* Conditional negative (only after authority approval): profile code disagrees with an independently authenticated same-listing identity and rejects `G-DATA-03` before provider, in both markets using actually supported sources.
* Control: a genuinely coherent different new listing, where every approved authoritative source says `9999`, remains admissible; the gate must not hard-code fixture identity.

### Done / rejection / rollback

Done requires the exact native targeted titles to pass, all above controls to pass, no FinMind request before a free-gate negative, and the full native suite to complete green (not cancelled). Reject any patch that derives expected identity from `input.market`, FinMind, sampling, name coincidence, or universal close coverage; that merely special-cases `9999`; or that silently weakens the existing assertion without Claude's decision. Rollback is removal of the newly approved binding/gate and its appended tests; the separate sampled-null fix and immutable prefix must remain untouched.

## Evidence and execution limitations

The supplied native CI receipts report job `120997440162` in run `40135972154` on runner `jcv-ci-1-p4`, with two real failures and later shutdown (`821` pass, `2` fail, `11` cancelled); I did not independently access those log files. I accept the supplied bounded reproduction as evidence that admission returns normally for both markets. This review adds a source-level explanation of why.

No tests were executed because the brief authorizes a report-only diagnostic and explicitly requires reporting execution limitations. No claim of suite green, native reproduction, runtime deployment, or globally impossible solution is made.
