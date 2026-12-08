import path from 'node:path';
import {fileURLToPath} from 'node:url';

// jcv-courses repo 根目錄：gate 的 spawn cwd、.tmp 暫存與收據都放這裡。
// 以前用 path.resolve(C,'../../../..') 推外層 P1 工作區；課程獨立成 repo 後，
// 外層是誰不再固定，所以明確錨在本 repo（lib → 新手投資講座 → lecture → root）。
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
