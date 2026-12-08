# R106-map execution charter

Scope: replace only materials/market-observer.html on jcv-dev. User authorized continued map work while teaching is frozen. No service restart, nginx config edit, teaching build, or private Artifact update.

Baseline: 1474152b78478229abec78cebce329c2060b67555d4a0da11b479b0587c3bc90.

Required sequence: source/content review; final content-addressed stage; real VM nginx isolated replay with corrupt-copy rejection; root approval of exact manifest; atomic publication; twelve-route HTTP body comparison against local bytes and archived baseline; frozen teaching SHA verification; registration.

Stop if baseline or reviewed bytes drift, scope broadens, or checks fail. No expected downtime; previous complete release remains rollback target. Do not authorize mutation until Claude review and native boundary review are read and findings resolved.
