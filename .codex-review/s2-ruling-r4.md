# IMAP S2 R4 implementation report

Date: 2026-10-23(Fri)

## Implemented

- Persisted admission records bind to the controller-selected physical evidence root.
- Persisted consumers synchronously reopen the immutable CAS and validate index URL, digest, timestamp, byte length, and raw bytes.
- Live snapshots carry a schema-validated admission marker; removing their official context or baseline fails closed.
- TPEx delisting pagination follows the confirmed `paging-offset`/`paging-size=10` contract, preserves one CAS receipt per response, and rejects missing, duplicate, wrong-year, malformed-date, and unknown-schema pages.
- TWSE delisting parsing explicitly limits this stock universe to four-digit securities while retaining strict date validation for applicable rows.
- Changed market membership fetches the complete deterministic official-action input set before any FinMind request.

## Verification

- `node --check lecture/新手投資講座/industry-map/pipeline/raw-store.mjs` — PASS.
- Persisted-consumer focused selection — 12/12 PASS.
- `node --test lecture/新手投資講座/industry-map/pipeline/s2-regressions.test.mjs` — 57/62 PASS, 5 FAIL, 0 skipped/todo.

## Remaining gap

S2 is **not approved**. Reverse TWSE-to-TPEx transfer still needs one canonical, reload-stable composite receipt derived from matching TWSE delisting and TPEx `DateOfListing` evidence. The positive reverse case and its three post-control negative variants therefore remain red. The fifth failure observed before the final typed-error normalization was the all-action-sources-unavailable reason code; the source now maps that transport failure to `G-DATA-03`, but the complete suite was not rerun after that final narrow change. No browser, production, staging, deployment, real FinMind, or full-ingest command was run.
