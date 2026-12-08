# IMAP v3.2 N60 終端 source 收據

Claude獨立跨模型與Pi同模型均STATIC PASS，source `1a8c1f904ccac5db81d577fccba354d09e2999cb23e35a90530dd6e48e438e73`；無新的阻擋bug。原生tiny sandbox六guard通過、舊cp EPERM重現；13項updater交易測試另列，不當helper證據。完整本機矩陣e2e/renderer source未變，58797checks×2仍有效，不當N60 runtime證據。

Claude的既有非阻擋partial import觀察以native root marker inventory處理：9 calculations inputs與9 release manifests全都存在且JSON可讀，沒有缺失；後續每次native witness及最終native會重查。不宣稱copy helper防同UID惡意race或中斷import自動復原。最早guard driver preflight SyntaxError另存絕對路徑見review-accepted.json，沒有啟動unit、不採認。

新版tools需重新凍結來源與tar；apply→rollback→reapply、實際early service、HTTP/HTTPS矩陣仍待完成，不把本頁STATIC PASS當測試機終局驗收。

[review accepted](evidence/2026-10-10-v32/resume2-staging-copy/review-accepted.json)；[native inventory](evidence/2026-10-10-v32/resume2-staging-copy/native-inventory-before.json)。
