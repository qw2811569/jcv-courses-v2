# 2026-09-20 R86 現行驗收

公開內容版本為 **R86**；目前視覺沿用 **R83**，VM release id `7b969491bed9a00bc5a6da2f41f4542a2104b54f869e8c25e7f45ad8d347fc41`。私人 Artifact **Version 92**（`1789882119-b2a5`），native 結果以現行收據為準。

HTTP：7 教材＋5 服務路由均200且body等於本機。收據：`完整備課網站驗收/2026-09-20-R86/live-http-r86-reread.json`、`完整備課網站驗收/2026-09-20-R86/service-http-r86-reread.json`。
原生：`完整備課網站驗收/2026-09-20-R83/native/native-receipt.json`、`root-byte-verification.json`。

R86 canonical local hashes（以 `current-materials-manifest.json` 為準）：course-hub `840dc76e78d84708d0b295a64ad82b5fd0092097803d9c225d6655993db9e768`；classroom `df0ab5d9206fbf72714e1edd407633a5e7627cead668bae514f7eecd6664739a`；after-class `777fda748fc3c23d26c1b6e763025e0ed7210e6dc1fde420dc903fc90385d6e3`；arrival `9e80d5a3c641c48d6f399c612ea21f9834fff3509350f6a5986918f8a1886722`；market-observer `cc1caf1d9e76f0c1037cb66a85aa96bbe9e2b8b1fc2f8dc9114c514f23e20746`；game `d3bdae84b81e5a2b6ef4b8777c1dce2984ed995538f7e71f15e4e1ca4aaf494d`；valuation `ee50142ac1921e77064c21940cfea2a024032a1066ebd3d6fa4c68d23c90ca95`；講稿 native source `6e6e77985d6733c6a130cf85eca5c884393cdc48770358bd80bba41aa28f62e4`；招生簡章 PDF `12266a5b5e51a596bf7fdb2505ecb497ec669482ecd4f3a65b0d6c8acbb3d540`。

本輪檢查項數：**46**。R83 視覺／發布結果以 R83 live/native 收據為準；完整 runner PASS／FAIL 仍以各輪原始 full-run 收據為準。

- `課堂主稿.json`：387,589 bytes，SHA-256 `f5a2aea991b9074b0858c3d7734b35515d4aea40397276fcdb6c9441f475bb60`。
- `分享教材/course-hub.html`：8,067 bytes，SHA-256 `52063ccd9d383984d8bb28d7230739810e5164e21698fb1f8f8a7d62bdab2284`。
- `分享教材/classroom.html`：2,167,451 bytes，SHA-256 `eeefc0549fb9ae03ef2c7f12d5fabf35abae405a17be934155960b854855bf93`。
- `分享教材/after-class.html`：2,506,808 bytes，SHA-256 `d25e5c7c72a94fe5ecc76de761bbd56d794529ddc7372d38dc50af3046a95601`。
- `分享教材/market-observer.html`：2,039,445 bytes，SHA-256 `c14c0f91e2055561aa5ebb7f741d8925f1bc690bcbee06e1b1283ad16b54f697`。
- `分享教材/arrival.html`：2,763 bytes，SHA-256 `9e80d5a3c641c48d6f399c612ea21f9834fff3509350f6a5986918f8a1886722`。
- `一支筆市場遊戲-投影版.html`：6,597 bytes，SHA-256 `906654b4675c93d9ed9b5efb24081c3b27f4fef83e48c5651059efb32ccf7fd3`。
- `奎叔完整備課-2026-09-15.html`：2,540,895 bytes，SHA-256 `f2160b3d1a29b4b0495bcf5f4828fed47979d01b0423f895853a7eb3f3797916`。
- `新手投資講座-招生簡章-2026-09-20.pdf`：2,515,663 bytes，SHA-256 `12266a5b5e51a596bf7fdb2505ecb497ec669482ecd4f3a65b0d6c8acbb3d540`。
- `分享教材/valuation-ai-ccl.html`：64,740 bytes，SHA-256 `ee50142ac1921e77064c21940cfea2a024032a1066ebd3d6fa4c68d23c90ca95`。

[本輪收據](./完整備課網站驗收/2026-09-20-R83/README.md)。本輪修正模型覆蓋、評分白話與時間表，55頁五視窗無溢出；未宣稱真人投影、iPhone Safari或跨帳號viewer已驗。

