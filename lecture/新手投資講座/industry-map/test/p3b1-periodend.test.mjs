import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJudgment } from '../lib/judgment-validation.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { toLegacyScoreInput } from '../lib/to-legacy-score-input.mjs';
import { checkApproval } from '../pipeline/approval-gate.mjs';
import { scoreDirections } from '../../../../frozen-inputs/self-media-84e7cbd/docs/self-media/stock-reports/2026-09-15-wave-candidates/corpus/market-wide/pipeline/score-engine.mjs';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const imap = 'lecture/新手投資講座/industry-map/';
const bytes = file => fs.readFileSync(path.join(root, file));
const read = file => JSON.parse(bytes(file));
const hash = data => createHash('sha256').update(data).digest('hex');
const before = read(imap + 'research/judgment/2026-10-09-a.json');
const candidatePath = imap + 'research/judgment/2026-10-09-b.json';
const candidate = read(candidatePath);
const proposal = read(imap + 'research/proposals/2026-10-09-periodend.json');
const provenance = read('migration/industry-map/p3b1-periodend-provenance.json');
const manual = read('migration/industry-map/p3b1-manual-items.json');
const get = (data, pointer) => pointer.slice(1).split('/').reduce((item, key) => item[key.replaceAll('~1', '/').replaceAll('~0', '~')], data);
const band = n => n === null ? null : n < 0 ? 'negative' : n < 10 ? 'below10' : n < 20 ? 10 : n < 30 ? 20 : n < 40 ? 30 : 40;

test('P3b1 candidate and open Codex proposals pass schemas and bind exact base bytes', () => {
  validateJudgment(candidate);
  validateSnapshot('proposal', proposal, 'G-ENG-02');
  assert.equal(candidate.bundleId, '2026-10-09-b');
  assert.deepEqual(candidate.basedOn, {
    kind: 'judgment-v2', path: imap + 'research/judgment/2026-10-09-a.json',
    sha256: hash(bytes(imap + 'research/judgment/2026-10-09-a.json')),
  });
  assert.equal(proposal.changes.length, 18);
  assert.equal(new Set(proposal.changes.map(p => p.field)).size, 18);
  assert.equal(manual.items.length, 0);
  assert.equal(provenance.status, 'pending-review');
  for (const change of proposal.changes) {
    assert.equal(change.author, 'codex'); assert.equal(change.requiredRole, 'claude');
    assert.equal(change.status, 'open'); assert.equal(change.from, null);
  }
});

test('P3b1 changes exactly the proposed periodEnd fields; existing PB and none are preserved', () => {
  const stripped = structuredClone(candidate);
  for (const entry of provenance.values) {
    const row = stripped.directions.find(d => d.representative.code === entry.code);
    assert.equal(row.valuation.eps.periodEnd, entry.decisionValue);
    const change = proposal.changes.find(p => p.field === `directions[code=${entry.code}].${entry.field}`);
    assert.equal(change.to, entry.decisionValue);
    delete row.valuation.eps.periodEnd;
  }
  stripped.bundleId = before.bundleId; stripped.basedOn = before.basedOn;
  assert.deepEqual(stripped, before);
  assert.deepEqual(candidate.directions.find(d => d.representative.code === '2883'), before.directions.find(d => d.representative.code === '2883'));
  assert.deepEqual(candidate.directions.find(d => d.representative.code === '3491'), before.directions.find(d => d.representative.code === '3491'));
});

test('P3b1 period, numeric model and upstream links read back from pinned original sources', () => {
  assert.equal(provenance.values.length, proposal.changes.length);
  for (const entry of provenance.values) {
    const source = bytes(entry.sourceFile);
    assert.equal(hash(source), entry.sourceSha256);
    const snippet = source.toString('utf8').split(/\r?\n/).slice(entry.lineStart - 1, entry.lineEnd).join('\n');
    assert.equal(snippet, entry.originalSnippet);
    if (entry.jsonPath) assert.deepEqual(get(JSON.parse(source), entry.jsonPath), entry.originalValue);
    assert.equal(entry.periodEnd, '2026-06-30');
    assert.equal(entry.periodEndDisplay, '2026-06-30(Tue)');
    for (const ref of [entry.modelValueProvenance, ...entry.modelLinks]) {
      assert.equal(hash(bytes(ref.sourceFile)), ref.sourceSha256);
      assert.deepEqual(get(read(ref.sourceFile), ref.jsonPath), ref.originalValue);
    }
  }
});

test('2026-09-18(Fri) P3b1 reproduces every legacy score, rank, gap and valuation band', () => {
  const prices = read(imap + 'test/fixtures/legacy-929-prices-0918.json');
  const rows = scoreDirections(toLegacyScoreInput(candidate, prices));
  assert.deepEqual(rows, scoreDirections(toLegacyScoreInput(before, prices)));
  const legacy = read(imap + 'test/fixtures/legacy-929-scored.json');
  assert.equal(rows.length, 20);
  for (const expected of legacy) {
    const row = rows.find(r => r.id === expected.id);
    for (const field of ['total', 'score', 'max', 'breakdown', 'rank', 'majorGaps', 'factorGaps', 'deductions']) {
      assert.deepEqual(row[field], expected[field], `${row.representative.code}.${field}`);
    }
    assert.equal(band(row.valuation.baseUpsidePct), band(expected.valuation.baseUpsidePct));
  }
});

test('P3b1 candidate without an adopted approval fails the adoption gate', () => {
  const pendingRoot = fs.mkdtempSync(path.join(tmpdir(), 'imap-pending-'));
  try {
    fs.mkdirSync(path.join(pendingRoot, imap, 'research/approvals'), { recursive: true });
    assert.throws(() => checkApproval({ bundle: candidate, bundleBytes: bytes(candidatePath), root: pendingRoot,
      evaluationDate: '2026-10-09', runDate: '2026-10-09' }), /G-ENG-02: missing or ambiguous adopted approval/);
  } finally { fs.rmSync(pendingRoot, { recursive: true, force: true }); }
});

test('P3b1 offline mechanical extraction regenerates byte-identical artifacts', () => {
  const files = [candidatePath, imap + 'research/proposals/2026-10-09-periodend.json',
    'migration/industry-map/p3b1-periodend-provenance.json', 'migration/industry-map/p3b1-manual-items.json'];
  const original = files.map(bytes);
  const result = spawnSync('python3', ['migration/industry-map/migrate-p3b1-periodend.py'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  files.forEach((file, i) => assert.deepEqual(bytes(file), original[i], file));
});
