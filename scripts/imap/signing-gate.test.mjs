import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runSigningGate } from './signing-gate.mjs';

function fixture(t, draft) {
  const dir = mkdtempSync(join(tmpdir(), 'imap-signing-gate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'signing-draft.json');
  writeFileSync(path, JSON.stringify(draft, null, 2) + '\n');
  return path;
}

function run(...args) {
  const { status, stdout, stderr } = runSigningGate(args);
  assert.equal(stderr, '');
  return { status, stdout: Buffer.from(stdout), receipt: JSON.parse(stdout) };
}

function annualDraft() {
  return {
    proposedRuntimeSchema: 'imap.filing-carry-policy/v2',
    selectedOption: null, signedScope: null, scopeSha256: null,
    ruling: { ownerRuling: null, ownerWords: null, decidedAt: null, ownerEvidenceRef: null },
    renewal: { renewalAdoptionRef: 'adoption', bundleSha256: 'bundle', judgmentSha256: 'judgment' },
    evidence: {
      article36ArchiveRef: 'archive', capitalBasisDate: 'date', capitalBasisRuleRef: 'rule',
      representatives: ['representative'], administrativeCalendar: 'calendar', priorAvailabilityRef: 'prior',
    },
    activation: {
      validFrom: 'start', validUntil: 'end', proposalSha256: 'proposal',
      implementationSha256: 'implementation', decisionSha256: 'decision', verificationRef: 'review',
    },
  };
}

function completedQ7Draft() {
  const source = new URL('../../docs/specs/imap/2026-11-18-q7b-r9-signing-draft.json', import.meta.url);
  function fill(value) {
    if (value === null) return 'SYNTHETIC';
    if (Array.isArray(value)) return value.length ? value.map(fill) : ['SYNTHETIC'];
    if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, fill(child)]));
    if (typeof value === 'string' && value.startsWith('pending')) return 'complete';
    return value;
  }
  const draft = fill(JSON.parse(readFileSync(source, 'utf8')));
  draft.decision.approvalReceiptRef = null;
  draft.engineering.status = 'complete';
  draft.engineering.pendingConsumers = [];
  return draft;
}

test('sign passes a filled draft, including boolean false and numeric zero', t => {
  const path = fixture(t, { policy: { enabled: false, days: 0 }, evidence: ['archive'] });
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 0);
  assert.equal(receipt.conclusion, 'PASS');
  assert.deepEqual(receipt.drafts[0].emptyFields, []);
});

test('non-owner empties in objects and arrays block signing and use escaped JSON Pointers', t => {
  const path = fixture(t, {
    evidence: { 'rs/a~b': [null, { source: null }, '  ', ' Pending review ', { status: 'complete' }], empty: [] },
    settings: {},
  });
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 1);
  assert.equal(receipt.conclusion, 'BLOCKED');
  const draft = receipt.drafts[0];
  assert.equal(draft.conclusion, 'BLOCKED');
  assert.equal(draft.emptyCount, 6);
  assert.equal(draft.blockingCount, 6);
  assert.deepEqual(draft.emptyFields.map(({ pointer, reason }) => [pointer, reason]), [
    ['/evidence/rs~1a~0b/0', 'null'],
    ['/evidence/rs~1a~0b/1/source', 'null'],
    ['/evidence/rs~1a~0b/2', 'blank'],
    ['/evidence/rs~1a~0b/3', 'pending'],
    ['/evidence/empty', 'empty_array'],
    ['/settings', 'empty_object'],
  ]);
  assert.ok(draft.emptyFields.every(field => field.owner === 'unknown' && field.blocksSigning));
  assert.equal(draft.emptyFields[0].section, 'evidence');
});

test('annual sign passes with only the seven documented signing-time fields empty', t => {
  const path = fixture(t, annualDraft());
  const { status, receipt } = run('--stage', 'sign', path);
  const draft = receipt.drafts[0];
  assert.equal(status, 0);
  assert.equal(draft.conclusion, 'PASS');
  assert.equal(draft.emptyCount, 7);
  assert.equal(draft.blockingCount, 0);
  assert.ok(draft.emptyFields.every(field => field.owner === '本人' && !field.blocksSigning));
});

test('an owner field name in evidence and holes inside signed terms still block', t => {
  const annual = annualDraft();
  annual.signedScope = { graceDays: null };
  annual.evidence.representatives = [{ ownerWords: null }];
  annual.evidence.administrativeCalendar = null;
  annual.activation.decisionSha256 = null;
  const path = fixture(t, annual);
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 1);
  assert.deepEqual(receipt.drafts[0].emptyFields.filter(field => field.blocksSigning)
    .map(({ pointer, owner }) => [pointer, owner]), [
    ['/signedScope/graceDays', 'unknown'],
    ['/evidence/representatives/0/ownerWords', 'RS'],
    ['/evidence/administrativeCalendar', 'OPS'],
    ['/activation/decisionSha256', 'P4'],
  ]);
});

test('an unfamiliar draft does not inherit signing-time exemptions by field name', t => {
  const path = fixture(t, { schema: 'unmapped/v1', selectedOption: null, evidence: { reviewRef: 'present' } });
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 1);
  assert.deepEqual(receipt.drafts[0].emptyFields, [{
    pointer: '/selectedOption', owner: 'unknown', section: 'selectedOption', reason: 'null', blocksSigning: true,
  }]);
});

test('known required fields block signing when omitted or marked pending at the end', t => {
  const annual = annualDraft();
  delete annual.renewal.renewalAdoptionRef;
  annual.activation.verificationRef = 'Independent review pending';
  const path = fixture(t, annual);
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 1);
  assert.deepEqual(receipt.drafts[0].emptyFields.filter(field => field.blocksSigning)
    .map(({ pointer, reason }) => [pointer, reason]), [
    ['/renewal/renewalAdoptionRef', 'missing'],
    ['/activation/verificationRef', 'pending'],
  ]);
  delete annual.evidence;
  annual.renewal = 'filled';
  const missingSection = run('--stage', 'sign', fixture(t, annual));
  assert.equal(missingSection.status, 1);
  assert.ok(missingSection.receipt.drafts[0].emptyFields.some(field => field.pointer === '/evidence' && field.reason === 'missing'));
  assert.ok(missingSection.receipt.drafts[0].emptyFields.some(field => field.pointer === '/renewal' && field.reason === 'expected_object'));
});

test('Q7-B reports pending controls and separates signing receipt from supporting work', t => {
  const path = fixture(t, {
    schema: 'imap.rotation-carry-binding-signing-draft/v1',
    decision: { approvalReceiptRef: null, manifestRef: null },
    targets: [{ researchRef: null, legalWindow: { status: 'pending', calendarRef: null } }],
    engineering: { status: 'U0-U4b component bytes only; final R9 closure pending', pendingConsumers: ['U8'] },
    r9Missing: [{ provider: 'U7／維運', status: 'pending' }, { provider: 'RS／Assistant／本人', status: 'pending' }],
    acceptance: { hostChecks: 'pending Assistant receipt' },
  });
  const { status, receipt } = run('--stage', 'sign', path);
  assert.equal(status, 1);
  assert.deepEqual(receipt.drafts[0].emptyFields.filter(field => !['missing', 'missing_checklist_items'].includes(field.reason))
    .map(({ pointer, owner, reason }) => [pointer, owner, reason]), [
    ['/decision/approvalReceiptRef', '本人', 'null'],
    ['/decision/manifestRef', 'P4', 'null'],
    ['/targets/0/researchRef', 'RS', 'null'],
    ['/targets/0/legalWindow/status', 'unknown', 'pending'],
    ['/targets/0/legalWindow/calendarRef', 'OPS', 'null'],
    ['/engineering/status', 'P4', 'pending'],
    ['/engineering/pendingConsumers', 'P4', 'pending'],
    ['/r9Missing/0/status', 'OPS', 'pending'],
    ['/r9Missing/1/status', 'unknown', 'pending'],
    ['/acceptance/hostChecks', 'unknown', 'pending'],
  ]);
  assert.ok(receipt.drafts[0].emptyFields.some(field => field.pointer === '/targets/0/expectedQuarter'
    && field.reason === 'missing' && field.owner === 'RS'));
  const blocked = run('--stage', 'sign', fixture(t, {
    schema: 'imap.rotation-carry-binding-signing-draft/v1', targets: 'filled', r9Missing: [],
    engineering: { pendingConsumers: [], status: 'complete', files: ['file'], closureSha256: 'closure' },
  }));
  assert.equal(blocked.status, 1);
  assert.ok(blocked.receipt.drafts[0].emptyFields.some(field => field.pointer === '/targets' && field.reason === 'expected_array'));
  assert.ok(blocked.receipt.drafts[0].emptyFields.every(field => field.pointer !== '/engineering/pendingConsumers'));
});

test('Q7-B cannot sign with the required R9 checklist cleared or partly deleted', t => {
  const draft = completedQ7Draft();
  assert.equal(run('--stage', 'sign', fixture(t, draft)).status, 0);
  const checklist = draft.r9Missing;
  const [removed] = checklist.splice(4, 1);
  checklist.reverse();
  const partial = run('--stage', 'sign', fixture(t, draft));
  assert.equal(partial.status, 1);
  const incomplete = partial.receipt.drafts[0].emptyFields.find(field => field.pointer === '/r9Missing');
  assert.equal(incomplete.reason, 'missing_checklist_items');
  assert.deepEqual(incomplete.missingItems, [removed.item]);
  draft.r9Missing = [];
  const empty = run('--stage', 'sign', fixture(t, draft));
  assert.equal(empty.status, 1);
  assert.equal(empty.receipt.drafts[0].emptyFields.find(field => field.pointer === '/r9Missing').missingItems.length, 9);
});

test('explicitly completed status text and populated reference paths pass', t => {
  const draft = completedQ7Draft();
  draft.engineering.status = 'All consumers verified, nothing pending.';
  draft.engineering.files[0].path = 'evidence/review/pending';
  draft.engineering.files[1].path = 'pending.md';
  const { status, receipt } = run('--stage', 'sign', fixture(t, draft));
  assert.equal(status, 0);
  assert.equal(receipt.drafts[0].blockingCount, 0);
});

test('Q7-B acceptance fields block when their status ends in pending', t => {
  for (const [key, text] of [
    ['hostChecks', 'Assistant receipt pending'],
    ['ci', 'Herdr PR pending'],
    ['review', 'Same-head independent review pending'],
  ]) {
    const draft = completedQ7Draft();
    draft.acceptance[key] = text;
    const { status, receipt } = run('--stage', 'sign', fixture(t, draft));
    assert.equal(status, 1, key);
    assert.deepEqual(receipt.drafts[0].emptyFields.filter(field => field.blocksSigning)
      .map(({ pointer, reason }) => [pointer, reason]), [[`/acceptance/${key}`, 'pending']]);
  }
});

test('draft is read-only, exits zero for empty inputs, and repeats byte for byte', t => {
  const ready = fixture(t, { active: true });
  const incomplete = fixture(t, { research: [null] });
  const input = readFileSync(incomplete);
  const first = run(ready, incomplete);
  const second = run('--stage', 'draft', ready, incomplete);
  assert.equal(first.status, 0);
  assert.equal(second.status, 0);
  assert.deepEqual(first.stdout, second.stdout);
  assert.deepEqual(readFileSync(incomplete), input);
  assert.equal(first.receipt.conclusion, 'REPORT');
  assert.equal(first.receipt.drafts[1].sha256, createHash('sha256').update(input).digest('hex'));
  const sign = run('--stage', 'sign', ready, incomplete);
  assert.equal(sign.status, 1);
  assert.deepEqual(sign.receipt.drafts.map(draft => draft.conclusion), ['PASS', 'BLOCKED']);
});

test('unreadable and invalid inputs report unavailable and fail closed on sign', t => {
  const broken = fixture(t, {});
  const nonObject = fixture(t, [null]);
  writeFileSync(broken, '{"broken":');
  const missing = broken + '.missing';
  for (const [stage, exit] of [['draft', 0], ['sign', 1]]) {
    const { status, receipt } = run('--stage', stage, missing, broken, nonObject);
    assert.equal(status, exit);
    assert.deepEqual(receipt.drafts.map(draft => draft.conclusion), Array(3).fill('UNAVAILABLE'));
    assert.deepEqual(receipt.drafts.map(draft => draft.issue), ['UNREADABLE', 'INVALID_JSON', 'EXPECTED_OBJECT']);
    assert.deepEqual(receipt.drafts.map(draft => draft.emptyCount), [null, null, null]);
    assert.equal(receipt.drafts[0].sha256, null);
    assert.match(receipt.drafts[1].sha256, /^[a-f0-9]{64}$/);
  }
});

test('invalid arguments return a usage error', () => {
  for (const args of [[], ['--stage', 'release', 'file'], ['--stage'], ['--unknown', 'file']]) {
    const result = runSigningGate(args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^Usage:/);
  }
});
