import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { inventory, repoRoot } from '../../../../scripts/imap/renewal-inventory.mjs';
import { verifyRenewal, temporaryCopy, applyExpiryDrafts, bindSyntheticClosure, bundleInput, approvalResult } from '../../../../docs/specs/imap/proposals/2027-renewal/verify.mjs';
import { tryAssemble } from '../pipeline/assemble.mjs';
import { coreFixture } from './core-fixtures.mjs';
import { validateRubric } from '../lib/judgment-validation.mjs';
import { calculateDirections } from '../pipeline/assemble.mjs';

const dir = resolve(repoRoot, 'docs/specs/imap/proposals/2027-renewal');
for (const id of ['2026-10-09-b', '2026-10-09-c']) {
  test(`${id}: a cross-year expiry passes format and covered-date assembly without changing results`, () => {
    const root = temporaryCopy();
    try {
      const fixture = coreFixture();
      const before = { ...fixture, ...bundleInput(root, id, '2026-10-12') };
      const expected = tryAssemble(before);
      assert.equal(expected.status, 'PASS');
      applyExpiryDrafts(root); bindSyntheticClosure(root);
      const candidate = bundleInput(root, id, '2027-01-04');
      assert.equal(candidate.rubric.effectiveTo, '2027-06-30');
      assert.doesNotThrow(() => validateRubric(candidate.rubric));
      const after = tryAssemble({ ...fixture, ...bundleInput(root, id, '2026-10-12') });
      assert.equal(after.status, 'PASS', JSON.stringify(after));
      assert.deepEqual(after.assembled.directions, expected.assembled.directions);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  test(`${id}: cross-year format preserves calendar dates, order, rule fields and effective boundaries`, () => {
    const root = temporaryCopy();
    try {
      applyExpiryDrafts(root); bindSyntheticClosure(root);
      const input = bundleInput(root, id);
      const fixture = coreFixture();
      for (const effectiveTo of ['2028-02-29', input.rubric.effectiveFrom]) {
        assert.doesNotThrow(() => validateRubric({ ...input.rubric, effectiveTo }));
      }
      for (const effectiveTo of [undefined, null, 20270630, '', '2027-6-30', '2027-06-30T00:00:00Z',
        '2027-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-06-31', '2026-01-01']) {
        const rubric = { ...input.rubric, effectiveTo };
        assert.throws(() => validateRubric(rubric), undefined, String(effectiveTo));
        assert.throws(() => calculateDirections({ ...fixture, ...input, rubric }), error => error.code === 'G-ENG-01');
      }
      for (const mutate of [
        r => { r.factorWeights.轉 = 21; },
        r => { r.catalystQuarter = '2027Q1'; },
        r => { r.financialFactor.periods.to = '2026Q3'; },
        r => { r.valuationBands[0][1] = 9; },
        r => { r.seatRule.priority.minTotal = 0; },
      ]) {
        const rubric = structuredClone(input.rubric); mutate(rubric);
        assert.throws(() => validateRubric(rubric));
      }
      // Reaching the unchanged calendar gate proves the window admits the endpoint,
      // not that a 2027 calendar or any genuine renewal approval has been adopted.
      for (const date of ['2027-01-04', '2027-06-30']) {
        assert.equal(tryAssemble({ ...fixture, ...bundleInput(root, id, date) }).reasonCode, 'G-CAL-01');
      }
      const beforeStart = id === '2026-10-09-c' ? '2026-10-07' : '2026-09-26';
      for (const date of [beforeStart, '2027-07-01']) {
        assert.equal(tryAssemble({ ...fixture, ...bundleInput(root, id, date) }).reasonCode, 'G-ENG-03');
      }
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}
test('renewal inventory pins every research file and exact date field line', () => {
  const expected = JSON.parse(readFileSync(join(dir, 'inventory.json')));
  assert.deepEqual(inventory(), expected);
  assert.equal(expected.rows.filter(row => row.kind === 'expiry').length, 487);
  for (const row of expected.rows) {
    const line = readFileSync(resolve(repoRoot, row.file), 'utf8').split('\n')[row.line - 1];
    assert.ok(line.includes(row.value), row.file + ':' + row.line);
  }
});
test('JC-56 contract update accepts cross-year format while renewal adoption remains blocked', () => {
  const report = verifyRenewal();
  assert.equal(report.status, 'PASS_FORMAT_COMPATIBLE_RENEWAL_BLOCKED');
  assert.match(report.schemaContract, /JC-56/);
  assert.equal(report.coveredDate.candidateAssemble, 'PASS');
  assert.equal(report.directions.scoresRanksValuationsSeatsUnchanged, true);
  assert.equal(report.directions.candidateExpiredEvidenceRetained, 20);
  assert.equal(report.directions.staleEPSWithNewerFixtureFiling, 18);
  assert.deepEqual(report.hashes, JSON.parse(readFileSync(join(dir, 'candidate-hashes.json'))));
});
test('missing recursive b renewal, late boundary, source drift, and unapproved content still stop', () => {
  const root = temporaryCopy();
  try {
    applyExpiryDrafts(root); bindSyntheticClosure(root);
    assert.equal(approvalResult(bundleInput(root, '2026-10-09-c', '2027-06-30')).status, 'PASS');
    assert.equal(approvalResult(bundleInput(root, '2026-10-09-c', '2027-07-01')).reasonCode, 'G-ENG-02');
    assert.equal(tryAssemble({ ...coreFixture(), ...bundleInput(root, '2026-10-09-c', '2027-06-30') }).reasonCode, 'G-CAL-01');
    assert.equal(tryAssemble({ ...coreFixture(), ...bundleInput(root, '2026-10-09-c', '2027-07-01') }).reasonCode, 'G-ENG-03');
    const bPath = join(root, 'lecture/新手投資講座/industry-map/research/approvals/2026-10-09-b-dates-v2.json');
    const b = JSON.parse(readFileSync(bPath)); b.validUntil = '2026-12-31'; writeFileSync(bPath, JSON.stringify(b));
    assert.equal(approvalResult(bundleInput(root)).reasonCode, 'G-ENG-02');
    b.validUntil = '2027-06-30'; writeFileSync(bPath, JSON.stringify(b));
    const input = bundleInput(root); input.judgment.directions[0].headlineTemplate = 'UNAPPROVED TEST CHANGE';
    input.judgmentBytes = JSON.stringify(input.judgment);
    assert.equal(approvalResult(input).reasonCode, 'G-ENG-02');
    assert.throws(() => applyExpiryDrafts(root), /source drift/);
    assert.throws(() => applyExpiryDrafts(repoRoot), /only a temporaryCopy/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('renewed format preserves approval validity, decision, exact hashes and recursive ancestor gates', () => {
  const root = temporaryCopy();
  try {
    applyExpiryDrafts(root); bindSyntheticClosure(root);
    const input = () => bundleInput(root);
    assert.equal(approvalResult(input()).status, 'PASS');
    const approvals = 'lecture/新手投資講座/industry-map/research/approvals/';
    const cases = [
      ['2026-10-09-c.json', a => { a.validFrom = '2027-01-05'; }, /outside validity/],
      ['2026-10-09-c.json', a => { a.validUntil = '2027-01-03'; }, /outside validity/],
      ['2026-10-09-c.json', a => { a.decidedAt = '2027-01-05'; }, /decision after run date/],
      ['2026-10-09-c.json', a => { a.rubricSha256 = '0'.repeat(64); }, /rubric bytes not adopted/],
      ['2026-10-09-c.json', a => { a.bundleSha256 = '0'.repeat(64); }, /missing or ambiguous/],
      ['2026-10-09-c.json', a => { a.reviews[0].sha256 = '0'.repeat(64); }, /reference hash mismatch/],
      ['2026-10-09-b-dates-v2.json', a => { a.validFrom = '2027-01-05'; }, /outside validity/],
      ['2026-10-09-b-dates-v2.json', a => { a.validUntil = '2026-12-31'; }, /outside validity/],
      ['2026-10-09-b-dates-v2.json', a => { a.decidedAt = '2027-01-05'; }, /decision after run date/],
      ['2026-10-09-b-dates-v2.json', a => { a.supersedes.sha256 = '0'.repeat(64); }, /reference hash mismatch/],
    ];
    for (const [file, mutate, detail] of cases) {
      const path = join(root, approvals, file); const bytes = readFileSync(path);
      try {
        const value = JSON.parse(bytes); mutate(value); writeFileSync(path, JSON.stringify(value));
        const result = approvalResult(input());
        assert.equal(result.reasonCode, 'G-ENG-02', file);
        assert.match(result.detail, detail, file);
      } finally { writeFileSync(path, bytes); }
      assert.equal(approvalResult(input()).status, 'PASS');
    }
    const parent = join(root, input().judgment.basedOn.path); const bytes = readFileSync(parent);
    try {
      writeFileSync(parent, Buffer.concat([bytes, Buffer.from('\n')]));
      const result = approvalResult(input());
      assert.equal(result.reasonCode, 'G-ENG-02');
      assert.match(result.detail, /reference hash mismatch/);
    } finally { writeFileSync(parent, bytes); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
