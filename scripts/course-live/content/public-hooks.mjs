// JC-120 受管 loader hook：只在 materials-920（公開目標）載入。
// 公開建置不需要一支筆主持資源（只進私人備課頁），所以把 sync-current-prep-game.mjs 換成空模組：
// 不重產 pen-game-resources.json 與私人教案，也就不會把剔除掉的主持欄位寫回暫存區。
export async function load(url, context, nextLoad) {
  if (url.endsWith('/sync-current-prep-game.mjs')) {
    return {format: 'module', source: 'export {};', shortCircuit: true};
  }
  return nextLoad(url, context);
}
