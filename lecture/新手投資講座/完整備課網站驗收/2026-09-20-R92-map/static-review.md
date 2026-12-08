# R92-map 單頁發布 static review

2026-09-20(Sun)。本檔只做檔案、腳本與既有收據的 static review；沒有執行 publish、verify-live 或 register，也不宣稱 R92 已發布。R88 主稿、簡報、私人稿與 Version 94 維持凍結。

## 結論與分數

| 軸 | 評分 | 判定 |
|---|---:|---|
| CodeCorrectness | 9/10 | 條件式 GO；R92 的單檔範圍、baseline、雜湊、原子切換與 rollback 目標接線正確。 |
| LiveReadiness | 9/10-static/replay | 切換前已有真 VM nginx replay、production-derived config/UID、破壞副本反證、baseline/current 未動與 approved manifest 對帳；publish 後回讀與 register 是後置驗收，不能倒置成切換前 gate。 |

## 已核對的範圍與證據

- `stage-r92-map-vm.sh` 只將 `分享教材/market-observer.html` 放入 payload；`publish-r92-map-vm.sh:17-23` 重建單檔 manifest，沒有加入課程、簡報或私人稿。
- 發布端固定要求 baseline `4e6725df1031664e383e54d3849ad284745b88c3017a6d8b7cdb26deac08fcd9`（`publish-r92-map-vm.sh:50-56`）；`replay-remote.sh:3-11` 使用同一 baseline，符合本輪指定值。
- 遠端 release 建立後以 inventory assert 只允許 `materials/market-observer.html` 與 `.jcv-r92-map-release.json` 改變（`publish-r92-map-vm.sh:66-89`），再以 symlink + `mv -Tf` 原子切換（`:91-94`）。payload 本機／遠端 hash 也在切換前對帳（`:39-45`）。
- `pre-publish-freeze.json` 宣告唯一變更為 `research-coverage/nanya`、scores unchanged，並釘住三份 R88 teaching freeze SHA；`register-single-asset.py:13-20` 會再次核對這三份 SHA、Version 94 與 12 路單資產邊界。
- proof 的 `r92-nanya-forward/coverage-refresh.mjs` 有外部 approval gate：要求 `APPROVED_FOR_OBSERVER`、`FACTUAL_COVERAGE_ONLY`，並核對 copy、renderer、Claude correction 三個 SHA（`:11-18`）；我實際以 `preview:true/false` 各渲染一次，兩次皆成功、輸出 2,073 bytes。`coverage-approval.json` 明確排除 forward PE、40–50%候選資格與 teaching changes。
- R92 `replay.log` 已記錄：baseline 為指定 hash、manifest `0e29da2e…2799a`、nginx config test 成功、corrupt replay rejected、current unchanged。`browser.json` 也記錄 desktop 1280／mobile 390 均無 horizontal overflow、27 cards 可見、無 JS error；這些是既有收據，我未重新連 VM 或開瀏覽器。
- `replay-approved-manifest.sha256` 已存在，內容為 `0e29da2e9f931fd3726c36afa9a8eedee9dcb7c8b2fce379ff663658bba2799a`，與 replay.log 的 manifest SHA 相同；root 另已實算 stage manifest 對帳一致。這滿足 publish 腳本的 replay approval prerequisite。
- 正式 builder `pipeline/build-observer.mjs:7-8` 已接入 `renderR92ResearchCoverage` 與 `buildReviewedScores`；`coverage-draft.mjs` 是未採用的內部敏感度預覽，不是正式 consumer。root 的 exact-delta 驗證另確認只有 research coverage 變更，score、valuation、講稿與凍結檔不變。

## 切換前仍須保留的停點

目前沒有發現新的切換前實質缺口。唯一停點仍是 execution charter 所列的 baseline／manifest／受審檔或來源不符、範圍外變動、回讀失敗或 rollback 失敗；不可用手寫命令繞過腳本 gate。

publish 後仍要依序執行 `verify-live.py` 的 12 路回讀與單檔 boundary（`verify-live.py:3-30`），再執行 `register-single-asset.py` 的 metadata 登記（`:9-41`）。這些是切換後驗收與登記，不是本次 GO-mutate 前置審查的循環條件。

`STATUS.md` 所說的 `coverage-draft.mjs` 未接正式 builder，指的是另一個內部敏感度預覽；正式 builder 的接線已由 `pipeline/build-observer.mjs:7` 明確改讀 R92 `coverage-refresh.mjs`。proof approval 仍只支持 factual coverage，不能把外部 350 元目標價當成同窗獲利或正式排名採用。

## 最終判斷

R92 的發布腳本與 rollback/baseline/manifest 邊界具備可審的 fail-closed 結構；replay 收據、approved manifest、stage 對帳與正式 builder 接線均已具備。**GO-mutate 前置審查通過（CodeCorrectness 9/10；LiveReadiness 9/10-static/replay）**。這只授權 root 依 execution charter 進行後續切換；目前仍不宣稱 R92 已發布，publish 後的 12 路回讀、boundary 與 register 仍須按順序完成。
