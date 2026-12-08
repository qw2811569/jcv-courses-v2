# R62b story-keys 分隔與字級實測

沒有改builder／layout／主稿。使用Playwright真正切換每張slide，讀取31張含story-keys的可見DOM、每個span的computed style與bounding box。

## 修改前

`story-keys-before.json`：1280×720與390×844各31張皆沒有可辨识分隔，span相鄰距離不滿3px；頁面無橫向溢出，但字仍黏在一起。狀態WAIT_CSS_RULES，沒有把無overflow當作可讀PASS。

## 修改後：本機與VM均已驗

- `story-keys-after.json`：本機。
- `story-keys-live-after.json`：VM真實HTTPS頁 `https://34-80-207-76.sslip.io/invest-class/materials/classroom.html`。
- 兩個viewport的HTTP body都逐byte等於檢查時本機classroom。
- 1280×720：31張全部flex分隔；gap12.8px，實測最小相鄰間距12.796875px；字級18.56px。
- 390×844：31張全部flex分隔；gap7px，實測最小間距7px；字級17px。
- 兩尺寸、本機/live皆零story-key越出水平viewport、零document橫向溢出、零JS pageerror。
- 所有檢查頁的story-key框底部在viewport內（本機最大bottom桌機427.7px、手機449.95px）。

這證明關鍵詞已在實際瀏覽器分開、可換行且沒有水平超出；不宣稱D教室後排看得清。桌機字級現為18.56px，實體投影後排辨識仍由現場驗收決定。私人Artifact同步不在此次CSS檢查範圍。

工具：`.tmp/course-r62-print/check-story-keys.cjs`（第二參數可傳live URL）。本輪没有大截圖／PDF。
