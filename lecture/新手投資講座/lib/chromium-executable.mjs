import fs from 'node:fs';

// Mac 備課機沿用本機 Google Chrome；開發 VM／乾淨 checkout 沒有它，就用 npm 裝的
// Playwright Chromium（`npx playwright install chromium`）。要指定別的執行檔，設
// PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH——跟 render-materials.mjs 同一個變數。
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const chromiumExecutablePath = () =>
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (fs.existsSync(MAC_CHROME) ? MAC_CHROME : undefined);
