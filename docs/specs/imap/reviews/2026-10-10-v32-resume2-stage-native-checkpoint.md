# IMAP v3.2 測試機 native 檢查點

新版tools固定tar `f47582f6d2db86210bd759ce903800fdfbe386cf0c334303479c80513c83ca26`，來源54b10d6、replay SHA1a8c1f90…438e73。舊route造成固定server preimage gate拒絕，原log保留；用前輪已知backup還原preimage後，新版apply→rollback→reapply均PASS，沒有放寬gate。candidate code.tar仍fee08f27…de965。

完整early service實跑LOCAL_PUBLISHED/critical-early、marketDateLabel2026-10-08(Thu)、FinMind0、networkFallback=false；native Result=success/ExecMainStatus0、RestrictSUIDSGID=yes、bin replay SHA與新tar一致。root 10 calculations/10 releases必要JSON皆完整（marker presence＋parse，不當所有歷史bytes驗證）。P2仍PID9354/NRestarts0/health200，timer disabled/inactive，舊early bytes未變。新early HTTP bytes通過。

程式deploy/HTTP→rollback/HTTP→redeploy，以及payload full→rollback early→restore full皆PASS。fixture install與byte-identical re-install、126 HTTPS fixture檔與negative path gates通過。完整540×2 HTTPS矩陣正在執行，current full/early matrices與回歸仍待，不宣稱測試機終局PASS。

native、HTTP、tools transaction完整收據見[evidence](evidence/2026-10-10-v32/resume2-stage-native-checkpoint/imap-v32-resume2-stage-early-service-readback.json)。
