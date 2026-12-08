# R90 map-only release charter
Authorized scope: publish only materials/market-observer.html to the existing public course release, retain all other public assets and frozen R88 teaching content / native Version 94.
Baseline: 4970180119668460e5722e5eb6240971fe8a24c1b1c7188b84b6cb2db4985fef.
Approved-source asset SHA: ab338692112f8558b8f083cfc1536ba9b5c2e7e4d8abd763dbefd800da043429.
Replay manifest SHA: 6d8c0b2bc6ad6247953d259996f9d94eef92c190ebbe9c59ba201e2de30cde87.
Replay: real VM nginx binary and production-derived location config, www-data, isolated 127.0.0.1 port; successful serving, rejected corrupted replay copy, 404 missing asset, current pointer unchanged.
Steps: independent release review; run publish-r90-map-vm.sh only if approved; read back all 12 routes and compare to local + R89 baseline; register single-asset metadata; run current-course-sync; browser verify live map.
Downtime: zero intended, atomic symlink switch.
Rollback: if post-switch route/boundary check fails, restore the baseline symlink and verify previous route SHA; do not rebuild frozen materials. Budget one restore and readback.
Stop: unexpected baseline, payload/hash drift, out-of-scope changed file, or failed rollback. Do not overwrite a concurrent release.
