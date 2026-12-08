import { readFileSync } from 'node:fs';
export const industryNames = JSON.parse(readFileSync(new URL('./industry-names.json', import.meta.url), 'utf8'));
export function industryLabel(market, code) {
  const normalized = String(code).padStart(2, '0');
  const name = industryNames.markets[market]?.[normalized] ?? `其他（代碼 ${normalized}）`;
  return `${name} · ${{ TWSE: '上市', TPEx: '上櫃' }[market] ?? market}`;
}
