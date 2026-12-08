import fs from 'node:fs';
import assert from 'node:assert/strict';

const spec = fs.readFileSync(new URL('../../../../docs/specs/2026-10-08-industry-map-autoupdate.md', import.meta.url), 'utf8');
export function appendixRows(letter) {
  const section = spec.split(`## 附錄 ${letter}：`)[1]?.split('\n## ')[0];
  assert.ok(section, `spec appendix ${letter} exists`);
  const rows = section.split('\n').filter(line => /^\| (?:\d|暫|初分)/.test(line))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
  assert.equal(rows.length, 20, `appendix ${letter} has all directions`);
  return rows;
}

export function scoreCells(row) {
  return [row.rank, `${row.representative.code} ${row.representative.name}`, row.total,
    ...['轉', '缺', '漲', '財', 'valuation', 'catalyst'].map(key => row.breakdown[key])];
}
export function rankNumber(label) {
  assert.match(label, /^(?:(?:暫|初分) )?\d+$/);
  return Number(label.match(/\d+$/)[0]);
}
