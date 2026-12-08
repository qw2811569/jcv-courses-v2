import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeValuation, RUBRIC_V2 } from '../lib/valuation-math.mjs';
import { toLegacyScoreInput } from '../lib/to-legacy-score-input.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { calculateDirections, assemble, validateScores } from '../pipeline/assemble.mjs';
import { scoreDirections } from './score-engine-v2.mjs';
import { checkApproval } from '../pipeline/approval-gate.mjs';
import { renderCandidatePage } from '../render/candidate-page.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const base = 'lecture/新手投資講座/industry-map/';
const read = path => readFileSync(join(root, base, path), 'utf8');
const judgmentBytes = read('research/judgment/2026-10-09-c.json'), rubricBytes = read('research/rubric/2026-10-09-negval.json');
const judgment = JSON.parse(judgmentBytes), rubric = JSON.parse(rubricBytes);
const adopted = { judgment, judgmentBytes, rubric, rubricBytes, root, evaluationDate: '2026-10-08', runDate: '2026-10-09' };
const expected = { '3231':54,'1303':47,'3017':44,'6213':39,'2344':37,'6446':34,'6781':32,'6442':30,'2345':28,'1560':27,'2883':24,'3491':24,'6782':14,'3661':12,'2330':10,'3029':10,'3037':7,'2327':5,'1519':2,'2404':2 };
const cached = JSON.parse(read('test/fixtures/rubric-v2-20261008.json'));
test('2026-10-08(Thu) cached 20-direction totals and seats equal independent brief expectations', () => {
  const rows = calculateDirections({ ...adopted, ...cached });
  assert.equal(rows.length, 20);
  for (const row of rows) assert.equal(row.scores.total, expected[row.representative.code], row.representative.name);
  assert.deepEqual(rows.filter(r => r.seat === 'priority').map(r => r.representative.code), ['3231']);
  assert.deepEqual(rows.filter(r => r.seat === 'watch').map(r => r.representative.code).sort(), ['1303','3017']);
  assert.equal(rows.find(r => r.representative.code === '2883').scores.rank, rows.find(r => r.representative.code === '3491').scores.rank);
  const zero = rows.find(r => r.representative.code === '6442');
  assert.ok(zero.rankingSensitivity.some(s => s.after === 22 && s.versusTotal === 28 && s.result === 'behind'));
  const neg = rows.find(r => r.representative.code === '1303');
  assert.ok(neg.rankingSensitivity.some(s => s.after === 43 && s.versusTotal === 44 && s.result === 'behind'));
});
for (const quality of ['anchored','research']) test('exact negative boundary survives binary64 rounding: ' + quality, () => {
  const input = toLegacyScoreInput(judgment, Object.fromEntries(cached.market.stocks.map(r=>[r.code,r.close])), RUBRIC_V2).directions[0];
  const value = computeValuation({ method:'pe', quality, comparable:true, close:'100', eps:'89.999999999999999999999999999', multiple:'1' }, RUBRIC_V2);
  const row = scoreDirections([{ ...input, valuation:{ ...input.valuation, baseUpsidePct:-10, exactValuation:value } }])[0];
  assert.equal(row.breakdown.valuation,-8); assert.ok(row.majorGaps.includes('基準估值低於現價'));
  assert.equal(row.deductions.find(d=>d.key==='valuation').points,28);
});
test('total can reach -20; factor/catalyst scores and deduction sum remain valid', () => {
  const input = toLegacyScoreInput(judgment, Object.fromEntries(cached.market.stocks.map(r=>[r.code,r.close])), RUBRIC_V2).directions[0];
  for (const factor of Object.values(input.factors)) { factor.level=0; delete factor.gapStatus; }
  input.catalyst={event:false,dated:false,profitLink:false,sources:[]};
  input.valuation.exactValuation=computeValuation({method:'pe',quality:'research',comparable:true,close:'100',eps:'1',multiple:'1'},RUBRIC_V2);
  const row=scoreDirections([input])[0]; assert.equal(row.total,-20);assert.equal(row.deductions.reduce((n,d)=>n+d.points,0),120);
  validateScores([row],true);assert.throws(()=>validateScores([row]),/G-ENG-01/);
});
test('approved rule-only migration preserves direction content and attributes score/rank/seat changes to rule', () => {
  const previous = JSON.parse(read('research/judgment/2026-10-09-b.json'));
  assert.equal(canonicalJson(previous.directions), canonicalJson(judgment.directions));
  assert.equal(checkApproval({bundle:judgment,bundleBytes:judgmentBytes,rubricBytes,root,evaluationDate:'2026-10-08',runDate:'2026-10-09'}).status,'PASS');
  const input = coreFixture('2026-10-12'); input.judgment = previous; input.judgmentBytes = read('research/judgment/2026-10-09-b.json'); input.root = root; const old = assemble(input);
  const baseline={...input,assembled:old.assembled,releaseId:old.packet.packet.releaseId};
  const result=assemble({...input,...adopted,evaluationDate:'2026-10-12',baseline});
  assert.ok(result.assembled.directions.some(r=>r.diff.reasons.includes('rule')));
  assert.ok(result.assembled.directions.every(r=>!r.diff.reasons.includes('judgment')));
  const html=renderCandidatePage(result.assembled,{releaseId:result.packet.packet.releaseId});
  assert.match(html,/估值分由 0 降為 -8/);
});
test('rule adoption rejects owner role mismatch, stale review bytes and decision before authorization', () => {
  assert.throws(()=>checkApproval({bundle:judgment,bundleBytes:judgmentBytes,rubricBytes,root,evaluationDate:'2026-10-08',runDate:'2026-10-08'}),/approval decision after run date/);
  const temp=mkdtempSync(join(tmpdir(),'imap-rubric-approval-'));
  try {
    cpSync(join(root,base+'research'),join(temp,base+'research'),{recursive:true});cpSync(join(root,'docs/specs/imap/reviews'),join(temp,'docs/specs/imap/reviews'),{recursive:true});
    const path=join(temp,base+'research/approvals/2026-10-09-c.json');const bytes=readFileSync(path,'utf8');const approval=JSON.parse(bytes);
    approval.role='claude';writeFileSync(path,JSON.stringify(approval));
    assert.throws(()=>checkApproval({bundle:judgment,bundleBytes:judgmentBytes,rubricBytes,root:temp,evaluationDate:'2026-10-08',runDate:'2026-10-09'}),/rule adoption requires owner/);
    writeFileSync(path,bytes);writeFileSync(join(temp,base+'research/reviews/2026-10-09-rubric-v2-codex-review-r2.md'),'結論：PASS\n');
    assert.throws(()=>checkApproval({bundle:judgment,bundleBytes:judgmentBytes,rubricBytes,root:temp,evaluationDate:'2026-10-08',runDate:'2026-10-09'}),/reference hash mismatch/);
  } finally {rmSync(temp,{recursive:true,force:true});}
});
