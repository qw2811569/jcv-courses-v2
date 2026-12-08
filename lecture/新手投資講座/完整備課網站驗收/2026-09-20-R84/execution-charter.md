# R84 發布執行章程

- round：R84
- 基準 VM release：R81 authoritative `7a8ac8827deeb57ec6ec77548b631fe70821ee49ac5264326cc9820600cff725`
- 本輪內容：7 張產業敘事圖改版接線；新圖由 canonical build 內嵌至私人備課、課堂投影、課後講義 3 個 consumer。
- 研究模型、估值資料、評分資料與主稿研究語義不在本輪發布範圍。
- scripts：`stage-r84-vm.sh`、`replay-remote.sh`、`publish-r84-vm.sh`。
- 順序：canonical 接線與 build → figure integrity/decode checks → stage → replay（隔離副本、污染反例、localhost HTTP readback）→ review／核准 replay manifest → publish 原子切換 → HTTP readback。
- `replay-approved-manifest.sha256` 必須由本輪 replay 產生；不可沿用 R81 核准雜湊。
- native Artifact freeze／readback 必須使用本輪新 source bytes；R81 Version 88 與 SHA 僅作歷史基準。
- 本輪只準備 scripts；尚未執行 stage、replay、publish 或 native freeze。
