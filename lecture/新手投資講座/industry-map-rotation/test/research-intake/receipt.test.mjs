import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, cpSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { canonicalJson, sha256, validateContract } from '../../rotation/contracts.mjs';
import { carryImplementation } from '../../rotation/carry-implementation.mjs';
import { engineeringManifest, verifyEngineeringManifest } from '../../rotation/engineering-manifest.mjs';
import { checkResearchIntake, intakeV2ReviewDigest } from '../../../../../scripts/imap/rotation-research-intake.mjs';
import { assemble } from '../../rotation/assemble.mjs';
import { createTestPublicationRoot, publish, readCurrent } from '../../rotation/publish.mjs';
import { pageRotationFiles } from '../../render/page-rotation-adapter.mjs';
import { useR1Roster } from '../rotation-engine-fixtures.mjs';
import { admissionFixture } from '../rotation-admission-fixtures.mjs';
import { syntheticFixture } from '../synthetic-fixtures.mjs';

const FILES = {
  policy: 'rotation-policy.json', pool: 'candidate-library.json', seed: 'rotation-seed.json',
  baseline: 'rotation-baseline.json', state: 'rotation-state.json',
  evidence: 'field-evidence.json', missing: 'missing-evidence.json', pendingFields: 'pending-fields.json',
};
const cli = fileURLToPath(new URL('../../../../../scripts/imap/rotation-research-intake.mjs', import.meta.url));
const r1 = JSON.parse(readFileSync(new URL('../../../../../scripts/imap/rotation-research-intake-r1.json', import.meta.url))).directions;
const calendarPath = 'lecture/新手投資講座/industry-map/research/calendar/2026.json';
const calendarBytes = readFileSync(new URL(`../../../../../${calendarPath}`, import.meta.url));
const at = '2026-11-17T00:00:00Z';
const until = '2026-12-31';
const researchCommit = '1'.repeat(40);
const ref = (path, value = path) => ({ path, sha256: sha256(canonicalJson(value)) });

// Entirely invented research-shaped bytes for this checker, in a fresh directory.
// Used only by offline synthetic tests, never as research evidence.
function fixture(t, mutate = () => {}, rebind = false, roster = r1) {
  const f = syntheticFixture(t);
  const root = mkdtempSync(join(tmpdir(), 'jc98-intake-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (file, value) => writeFileSync(join(root, file), canonicalJson(value));
  const header = schema => ({ schema: `imap.rotation-${schema}/v1`, version: 1, provenance: 'RESEARCH_CANDIDATE' });
  const pending = { status: 'pending', ownerRuling: null };
  const note = ref('notes/candidate-reference.json');
  const calendar = { path: calendarPath, sha256: sha256(calendarBytes) };
  const { pool, state } = f;
  const policy = JSON.parse(canonicalJson(f.policy)
    .replaceAll(f.evidence.path, note.path).replaceAll(f.evidence.sha256, note.sha256));
  const evidence = { ...header('field-evidence'), rows: [], sources: [] };
  const missing = { ...header('missing-evidence'), rows: [] };
  const pendingFields = { ...header('pending-fields'), rows: [] };
  for (const [i, d] of pool.directions.entries()) {
    d.candidates.forEach((candidate, j) => Object.assign(candidate, roster[i].stocks[j]));
    Object.assign(d.seed, roster[i].stocks.find(c => c.code === roster[i].originalRepresentativeCode));
    d.initialSeed = d.seed.code;
    Object.assign(state.directions[i], { incumbent: d.seed.code, eligibleHoldingSessions: 1 });
  }
  const seeds = pool.directions.map(d => ({ directionId: d.directionId, code: d.seed.code, market: d.seed.market, effectiveFrom: '2026-11-16' }));
  const seed = { ...header('seed-proposal'), ...pending, directions: seeds };
  const baseline = { ...header('baseline-proposal'), ...pending, date: '2026-11-17', calendarRef: calendar,
    directions: seeds.map(({ directionId, code, market }) => ({ directionId, code, market, sourceRef: note })) };

  Object.assign(pool, header('pool'), { poolVersion: 'november-candidate' });
  for (const [i, d] of pool.directions.entries()) {
    Object.assign(d, { name: `示例方向 ${i + 1}`, businessDefinition: '示例業務定義', definitionVersion: 'november-v1',
      comparisonLimit: '比較同類產品', competitionReason: '待審', seedRef: ref(FILES.seed, seed) });
    Object.assign(d.seed, { effectiveFrom: seeds[i].effectiveFrom, baselineRef: ref(FILES.baseline, baseline) });
    for (const c of d.candidates) {
      const sourceUrl = `https://research.invalid/original/${c.code}#section-2`;
      const source = { label: '示例原件', url: sourceUrl, date: '2026-11-17', validUntil: until };
      const slice = ref(`slices/${c.code}.json`);
      const raw = ref(`originals/${c.code}.json`);
      evidence.sources.push({ ...raw, url: sourceUrl });
      const review = ref(`reviews/${c.code}.json`);
      const locator = { repo: 'rs-candidate', commit: researchCommit, artifactRef: slice, jsonPointer: '' };
      Object.assign(c, { name: `示例公司 ${c.code}`, qualification: '待審研究', evidenceRefs: [raw], researchSliceRef: slice, reviewRefs: [review],
        peerDependencies: { status: 'none', reason: '固定本益比', contractRef: note, peers: [] } });
      const values = {
        factors: Object.fromEntries(['轉', '缺', '漲', '財'].map(k => [k, {
          level: 0.5, reason: '示例依據', sources: [source], observedAt: '2026-11-17', validUntil: until,
        }])),
        valuation: { method: 'pe', comparable: true, quality: 'anchored', sources: [source], validUntil: until,
          eps: { value: '10', window: '近四季', periodEnd: '2026-09-30' }, multiple: { value: '20', sourceTier: '示例參照' } },
        catalyst: { event: true, dated: true, profitLink: true, reason: '示例事件', sources: [source], validUntil: until },
        headlineTemplate: '示例公司 {close}',
      };
      Object.assign(c.research, { status: 'complete', contractRef: slice, missingFields: [], locator,
        factorsRef: slice, valuationInputsRef: slice, catalystRef: slice, headlineTemplateRef: slice,
        producedAt: at, reviewAvailableAt: at, availableAt: at, researchVersionSha: slice.sha256,
        fieldEvidence: Object.entries(values).map(([field, value]) => {
          evidence.rows.push({ directionId: d.directionId, code: c.code, field, value, sourceUrl, sourceSha256: raw.sha256,
            fetchedAt: at, validFrom: at, validUntil: until });
          return { fieldKey: field, jsonPointer: `/${field}`, valueRef: slice, rawRef: raw, locator: { ...locator, jsonPointer: `/${field}` },
            dataPeriod: '2026-Q3', observedAt: at, publishedAt: null, firstObservedAt: at, fetchedAt: at, sourceAvailableAt: at,
            validFrom: at, validUntil: until, invalidatedAt: null, reviewRef: review, directionId: d.directionId, candidateCode: c.code };
        }) });
    }
  }

  Object.assign(policy, header('policy'));
  Object.assign(state, header('state'), { calendarRef: calendar });
  const bind = () => {
    for (const d of pool.directions) {
      d.seedRef = ref(FILES.seed, seed);
      d.seed.baselineRef = ref(FILES.baseline, baseline);
    }
    Object.assign(policy, { poolRef: ref(FILES.pool, pool), baselineRef: ref(FILES.baseline, baseline) });
    Object.assign(state, { policySha: sha256(canonicalJson(policy)), poolSha: policy.poolRef.sha256,
      seedRef: ref(FILES.seed, seed), canonicalInputRef: policy.poolRef,
      inputRefs: [ref(FILES.policy, policy), policy.poolRef, calendar] });
  };
  bind();
  const manifest = { ...header('research-intake'), ...pending, researchCommit, asOf: at };
  const pack = { policy, pool, seed, baseline, state, evidence, missing, pendingFields, manifest };
  mutate(pack);
  if (rebind) bind();
  const files = {};
  for (const [kind, file] of Object.entries(FILES)) {
    write(file, pack[kind]);
    files[file] = sha256(readFileSync(join(root, file)));
  }
  write('manifest.json', { ...manifest, files });
  if (pack.originals) {
    mkdirSync(join(root, 'originals'));
    for (const [sha, data] of pack.originals) writeFileSync(join(root, 'originals', `${sha}.bin`), data);
  }
  return { root, write };
}

function bytes(...args) {
  // Separate regular files also work in sandboxes that forbid IPC for captured stdio.
  const scratch = mkdtempSync(join(tmpdir(), 'jc98-cli-'));
  const stdout = join(scratch, 'stdout'), stderr = join(scratch, 'stderr');
  const out = openSync(stdout, 'w'), err = openSync(stderr, 'w');
  try {
    const run = spawnSync(process.execPath, [cli, ...args], { stdio: ['ignore', out, err] });
    assert.ifError(run.error);
    return { status: run.status, stdout: readFileSync(stdout), stderr: readFileSync(stderr) };
  } finally {
    closeSync(out);
    closeSync(err);
    rmSync(scratch, { recursive: true, force: true });
  }
}
const rejectsWith = (root, code) => {
  const receipt = checkResearchIntake(root);
  assert.equal(receipt.result, 'RETURN');
  assert.ok(receipt.reasons.some(r => r.code === code), JSON.stringify(receipt.reasons));
  return receipt;
};

test('invented research-shaped package passes with 20 directions, 40 stocks and 160 covered fields; CLI is byte stable and read-only', t => {
  const { root } = fixture(t);
  const snapshot = () => Object.fromEntries(readdirSync(root).sort().map(file => [file, readFileSync(join(root, file))]));
  const before = snapshot();
  const first = bytes(root), second = bytes(root);
  assert.equal(first.status, 0, first.stderr.toString() || first.stdout.toString());
  assert.equal(second.status, 0);
  assert.deepEqual(first.stdout, second.stdout);
  assert.deepEqual(snapshot(), before);
  const receipt = JSON.parse(first.stdout);
  assert.equal(receipt.result, 'PASS');
  assert.deepEqual(receipt.roster, { directions: 20, stocks: 40 });
  assert.equal(receipt.missingEvidence.uncovered, 0);
  assert.deepEqual(receipt.pendingFields, []);
  assert.ok(Object.values(receipt.missingEvidence.byReason).every(count => count === 0));
  assert.equal(receipt.researchCommit, researchCommit);
  assert.match(receipt.contractCommit, /^[a-f0-9]{40}$/);
  assert.deepEqual(receipt.files, Object.fromEntries(Object.entries(before).map(([file, data]) => [file, sha256(data)])));
  console.log(`PASS fixture receipt SHA256 ${sha256(first.stdout)} (two runs, 20 directions, 40 stocks, 160 fields, 9 unchanged files)`);
});

const cases = [
  ['missing direction', ({ pool }) => pool.directions.pop(), 'DIRECTION_COUNT'],
  ['duplicate stock across directions', ({ pool }) => { pool.directions[1].candidates[1].code = pool.directions[0].candidates[1].code; }, 'DUPLICATE_STOCK'],
  ['more than two candidates in a direction', ({ pool }) => pool.directions[0].candidates.push({ ...pool.directions[1].candidates[1], code: '9970' }), 'CANDIDATE_COUNT'],
  ['policy schema mismatch', ({ policy }) => { policy.parameters.windows.short = 19; }, 'SCHEMA_INVALID'],
  ['evidence value violates its judgment field schema', ({ evidence }) => { evidence.rows[0].value = {}; }, 'SCHEMA_INVALID'],
  ['evidence missing original URL', ({ evidence }) => { delete evidence.rows[0].sourceUrl; }, 'SCHEMA_INVALID'],
  ['evidence missing original SHA', ({ evidence }) => { delete evidence.rows[0].sourceSha256; }, 'SCHEMA_INVALID'],
  ['evidence URL is local', ({ evidence }) => { evidence.rows[0].sourceUrl = 'file:///etc/passwd'; }, 'SCHEMA_INVALID'],
  ['original hash differs from the pool entry', ({ evidence }) => { evidence.rows[0].sourceSha256 = 'f'.repeat(64); }, 'POOL_EVIDENCE_MISMATCH'],
  ['wrong stock within a direction', ({ evidence }) => { evidence.rows[0].code = '9990'; }, 'UNEXPECTED_FIELD'],
  ['evidence is expired at manifest asOf', ({ evidence }) => { evidence.rows[0].validUntil = '2026-11-16'; }, 'EVIDENCE_VALIDITY'],
  ['overlapping missing evidence', ({ missing }) => missing.rows.push({ directionId: 1, code: r1[0].stocks[0].code, field: 'factors',
    reason: 'missing-source', detail: '缺原件' }), 'EVIDENCE_OVERLAP'],
  ['uncovered evidence', ({ evidence }) => evidence.rows.shift(), 'MISSING_EVIDENCE'],
  ['duplicate evidence', ({ evidence }) => evidence.rows.push(evidence.rows[0]), 'DUPLICATE_EVIDENCE'],
  ['encoded TEST token inside an evidence URL', ({ evidence }) => { evidence.rows[0].sourceUrl = 'https://research.invalid/%54EST_case'; }, 'SYNTHETIC_MARKER'],
  ['mixed research and TEST provenance', ({ pool }) => { pool.provenance = 'TEST/SYNTHETIC'; }, 'SYNTHETIC_MARKER'],
  ['research package masquerading as production', ({ pool }) => { pool.provenance = 'PRODUCTION'; }, 'RESEARCH_PROVENANCE_REQUIRED'],
  ['policy/pool ref names the wrong bytes', ({ policy }) => { policy.poolRef.sha256 = 'b'.repeat(64); }, 'REF_MISMATCH'],
  ['state names a different incumbent', ({ state }) => { state.directions[0].incumbent = r1[0].stocks[1].code; }, 'STATE_IDENTITY_MISMATCH'],
  ['state has prior selection', ({ state }) => { state.selectionRef = ref('outside/selection.json'); }, 'NOT_INITIAL_STATE'],
  ['seed directions repeat', ({ seed }) => { seed.directions[1].directionId = 1; }, 'DUPLICATE_DIRECTION'],
  ['unsigned pool falsely enables competition', ({ pool }) => Object.assign(pool.directions[0], {
    competition: 'enabled', comparisonStatus: 'comparable' }), 'AUTHORITY_NOT_PENDING'],
];
for (const [name, mutate, code] of cases) {
  test(`RETURN: ${name}`, t => rejectsWith(fixture(t, mutate).root, code));
}

test('RETURN with declared missing field even if the two tables cover all required fields', t => {
  const { root } = fixture(t, ({ evidence, missing }) => {
    const { directionId, code, field } = evidence.rows.shift();
    missing.rows.push({ directionId, code, field, reason: 'missing-review', detail: '缺獨立審閱' });
  });
  const receipt = rejectsWith(root, 'MISSING_EVIDENCE');
  assert.equal(receipt.missingEvidence.uncovered, 0);
  assert.equal(receipt.missingEvidence.byReason['missing-review'], 1);
  const first = bytes(root), second = bytes(root);
  assert.equal(first.status, 1);
  assert.equal(second.status, 1);
  assert.deepEqual(first.stdout, second.stdout);
  assert.equal(JSON.parse(first.stdout).result, 'RETURN');
  console.log(`RETURN fixture receipt SHA256 ${sha256(first.stdout)} (two runs, one declared missing review, zero uncovered)`);
});

test('RETURN if original file bytes change after manifest hashing, including JSON-equivalent edits', t => {
  const { root } = fixture(t);
  const file = join(root, FILES.missing);
  writeFileSync(file, Buffer.concat([readFileSync(file), Buffer.from(' ')]));
  const receipt = rejectsWith(root, 'SHA_MISMATCH');
  assert.equal(receipt.files[FILES.missing], sha256(readFileSync(file)));
});

test('RETURN if a package file is a symlink; the target is not read or hashed', t => {
  const { root } = fixture(t);
  const file = join(root, FILES.evidence);
  rmSync(file);
  symlinkSync(FILES.missing, file);
  assert.equal(rejectsWith(root, 'FILE_UNREADABLE').files[FILES.evidence], null);
});

test('RETURN if manifest has duplicate JSON keys or if the directory contains unlisted entries', t => {
  const { root } = fixture(t);
  writeFileSync(join(root, 'manifest.json'), '{"files":{},"files":{}}');
  writeFileSync(join(root, 'unlisted.json'), '{}');
  const receipt = rejectsWith(root, 'INVALID_JSON');
  assert.ok(receipt.reasons.some(r => r.code === 'UNEXPECTED_PACKAGE_ENTRY'));
});

const slot = (kind, jsonPointer, owner = '研究') => ({
  file: FILES[kind], jsonPointer, owner, reason: '尚無可核對的原件', expectedBy: '取得該份原件後',
});

function withPending({ pool, state, seed, pendingFields }) {
  const c = pool.directions[0].candidates[0];
  c.validity = null;
  c.reviewRefs = null;
  Object.assign(c.research, { status: 'pending', missingFields: ['獨立審查'], reviewAvailableAt: null, availableAt: null });
  c.research.fieldEvidence.forEach(e => { e.reviewRef = null; });
  pool.directions[0].seed.effectiveFrom = null;
  seed.directions[0].effectiveFrom = null;
  state.directions[0].selectedAt = null;
  state.directions[0].lastEvaluatedDate = null;
  state.directions[0].eligibleHoldingSessions = null;
  const candidate = '/directions/0/candidates/0';
  pendingFields.rows.push(
    slot('pool', `${candidate}/validity`),
    slot('pool', `${candidate}/reviewRefs`),
    ...c.research.fieldEvidence.map((_, i) => slot('pool', `${candidate}/research/fieldEvidence/${i}/reviewRef`)),
    slot('pool', `${candidate}/research/reviewAvailableAt`),
    slot('pool', `${candidate}/research/availableAt`),
    slot('pool', '/directions/0/seed/effectiveFrom', '本人'),
    slot('seed', '/directions/0/effectiveFrom', '本人'),
    slot('state', '/directions/0/selectedAt', '本人'),
    slot('state', '/directions/0/lastEvaluatedDate', 'P4'),
    slot('state', '/directions/0/eligibleHoldingSessions', 'P4'),
  );
}

test('PASS_PENDING on declared null validity, reviews and dates; CLI exit 3, byte stable and runtime schema stays strict', t => {
  const { root } = fixture(t, withPending, true);
  const first = bytes(root), second = bytes(root);
  assert.equal(first.status, 3, first.stderr.toString() || first.stdout.toString());
  assert.equal(second.status, 3);
  assert.deepEqual(first.stdout, second.stdout);
  const receipt = JSON.parse(first.stdout);
  assert.equal(receipt.result, 'PASS_PENDING');
  assert.deepEqual(receipt.reasons, []);
  assert.equal(receipt.pendingFields.length, 13);
  for (const kind of ['pool', 'state']) {
    assert.throws(() => validateContract(kind, JSON.parse(readFileSync(join(root, FILES[kind])))), /ROTATION_SCHEMA/);
  }
  console.log(`PASS_PENDING fixture receipt SHA256 ${sha256(first.stdout)} (two runs, 13 declared nulls; strict v1 rejects the same pool and state)`);
});

test('RETURN when a null date is absent from the pending sidecar', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    pack.pendingFields.rows = pack.pendingFields.rows.filter(r => r.jsonPointer !== '/directions/0/lastEvaluatedDate');
  }, true);
  rejectsWith(root, 'NULL_FIELD_NOT_DECLARED');
});

for (const [name, pointer] of [
  ['already filled', '/directions/0/selectedAt'],
  ['missing path', '/directions/20/selectedAt'],
  ['unrelated native null', '/priorStateRef'],
]) {
  test(`RETURN when a pending pointer is ${name}`, t => {
    const { root } = fixture(t, ({ pendingFields }) => pendingFields.rows.push(slot('state', pointer)));
    rejectsWith(root, 'PENDING_FIELD_NOT_NULL_OR_NOT_ALLOWED');
  });
}

test('RETURN when a real non-null date still disagrees in draft mode', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    pack.state.directions[1].selectedAt = '2026-11-15';
  }, true);
  rejectsWith(root, 'STATE_IDENTITY_MISMATCH');
});

test('RETURN when a draft package has a missing evidence value as well as declared null slots', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    pack.evidence.rows.pop();
  }, true);
  rejectsWith(root, 'MISSING_EVIDENCE');
});

const authorityDateSlots = [
  slot('policy', '/validFrom', '本人'), slot('policy', '/validUntil', '本人'), slot('baseline', '/date', '本人'),
];
function clearAuthorityDates({ policy, baseline }) {
  policy.validFrom = null;
  policy.validUntil = null;
  baseline.date = null;
}

test('PASS_PENDING when all three undecided authority/baseline dates are null and declared', t => {
  const { root } = fixture(t, pack => {
    clearAuthorityDates(pack);
    pack.pendingFields.rows.push(...authorityDateSlots);
  }, true);
  const receipt = checkResearchIntake(root);
  assert.equal(receipt.result, 'PASS_PENDING', JSON.stringify(receipt.reasons));
  assert.deepEqual(receipt.pendingFields, authorityDateSlots);
  assert.throws(() => validateContract('policy', JSON.parse(readFileSync(join(root, FILES.policy)))), /ROTATION_SCHEMA/);
});

test('RETURN for each of the three undecided dates when its null lacks a sidecar row', t => {
  const { root } = fixture(t, clearAuthorityDates, true);
  const receipt = rejectsWith(root, 'NULL_FIELD_NOT_DECLARED');
  for (const { file, jsonPointer } of authorityDateSlots) {
    assert.ok(receipt.reasons.some(r => r.code === 'NULL_FIELD_NOT_DECLARED' && r.file === file && r.location === jsonPointer));
  }
});

test('RETURN for each of the three date sidecar rows when the input already contains a date', t => {
  const { root } = fixture(t, ({ pendingFields }) => pendingFields.rows.push(...authorityDateSlots));
  const receipt = rejectsWith(root, 'PENDING_FIELD_NOT_NULL_OR_NOT_ALLOWED');
  for (const { file, jsonPointer } of authorityDateSlots) {
    assert.ok(receipt.reasons.some(r => r.code === 'PENDING_FIELD_NOT_NULL_OR_NOT_ALLOWED'
      && r.location === `${file}:${jsonPointer}`));
  }
});

function withoutResearchEvidence({ pool, evidence, pendingFields }) {
  evidence.rows = [];
  delete evidence.sources;
  for (const [i, d] of pool.directions.entries()) {
    for (const [j, candidate] of d.candidates.entries()) {
      candidate.reviewRefs = null;
      Object.assign(candidate.research, {
        status: 'pending',
        missingFields: ['factors', 'valuation', 'catalyst', 'headlineTemplate'],
        locator: null, factorsRef: null, valuationInputsRef: null, catalystRef: null, headlineTemplateRef: null,
        producedAt: null, reviewAvailableAt: null, availableAt: null, researchVersionSha: null,
        fieldEvidence: [],
      });
      const path = `/directions/${i}/candidates/${j}`;
      pendingFields.rows.push(slot('pool', `${path}/reviewRefs`), slot('pool', `${path}/research/reviewAvailableAt`),
        slot('pool', `${path}/research/availableAt`));
    }
  }
}

test('RETURN a supplement checklist of exactly 160 missing fields for a genuine pending research package', t => {
  const { root } = fixture(t, withoutResearchEvidence, true);
  const receipt = rejectsWith(root, 'MISSING_EVIDENCE');
  assert.equal(receipt.missingEvidence.uncovered, 160);
  assert.equal(receipt.pendingFields.length, 120);
  assert.equal(receipt.reasons.length, 160);
  assert.ok(receipt.reasons.every(r => r.code === 'MISSING_EVIDENCE'));
  const fields = new Set(receipt.reasons.map(r => r.location));
  assert.equal(fields.size, 160);
  for (const { directionId, stocks } of r1) {
    for (const { code } of stocks) {
      for (const field of ['factors', 'valuation', 'catalyst', 'headlineTemplate']) {
        assert.ok(fields.has(`${directionId}/${code}/${field}`));
      }
    }
  }
  console.log('RETURN all-missing research fixture: 160 distinct MISSING_EVIDENCE, no ROTATION_PENDING');
});

test('RETURN on undeclared reviewRefs null independently of missing research evidence', t => {
  const { root } = fixture(t, pack => {
    withoutResearchEvidence(pack);
    pack.pendingFields.rows.shift();
  }, true);
  const receipt = rejectsWith(root, 'NULL_FIELD_NOT_DECLARED');
  assert.ok(receipt.reasons.some(r => r.code === 'NULL_FIELD_NOT_DECLARED'
    && r.location === '/directions/0/candidates/0/reviewRefs'));
});

test('RETURN when either pending review timestamp lacks a sidecar row', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    pack.pendingFields.rows = pack.pendingFields.rows.filter(r => !/\/(?:reviewAvailableAt|availableAt)$/.test(r.jsonPointer));
  }, true);
  const receipt = rejectsWith(root, 'NULL_FIELD_NOT_DECLARED');
  for (const field of ['reviewAvailableAt', 'availableAt']) {
    assert.ok(receipt.reasons.some(r => r.code === 'NULL_FIELD_NOT_DECLARED' && r.location.endsWith(`/research/${field}`)));
  }
});

test('RETURN when review timestamps are filled but every candidate and field review ref is null', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    Object.assign(pack.pool.directions[0].candidates[0].research, { reviewAvailableAt: at, availableAt: at });
    pack.pendingFields.rows = pack.pendingFields.rows.filter(r => !/\/(?:reviewAvailableAt|availableAt)$/.test(r.jsonPointer));
  }, true);
  rejectsWith(root, 'REVIEW_TIMESTAMPS_WITHOUT_REFS');
});

for (const [name, mutate] of [
  ['commit', locator => { locator.commit = '2'.repeat(40); }],
  ['artifact SHA', locator => { locator.artifactRef = { ...locator.artifactRef, sha256: '2'.repeat(64) }; }],
  ['artifact path', locator => { locator.artifactRef = { ...locator.artifactRef, path: 'different-slice.json' }; }],
  ['JSON Pointer', locator => { locator.jsonPointer = '/valuation'; }],
]) {
  test(`RETURN when a field locator has another ${name}`, t => {
    const { root } = fixture(t, ({ pool }) => mutate(pool.directions[0].candidates[0].research.fieldEvidence[0].locator), true);
    rejectsWith(root, 'FIELD_LOCATOR_MISMATCH');
  });
}

test('RETURN on an independently substituted source URL even with the same SHA', t => {
  const { root } = fixture(t, ({ evidence }) => { evidence.rows[0].sourceUrl = 'https://research.invalid/other-original'; });
  rejectsWith(root, 'SOURCE_BINDING_MISMATCH');
});

test('RETURN for each pool entry outside the four evidence fields', t => {
  const { root } = fixture(t, ({ pool }) => {
    const entries = pool.directions[0].candidates[0].research.fieldEvidence;
    for (const jsonPointer of ['/factors/財', '/valuation/price']) {
      entries.push({ ...entries[0], jsonPointer,
        locator: { repo: 'different-repo', commit: '2'.repeat(40), artifactRef: ref('other.json'), jsonPointer },
        rawRef: ref('unindexed-original.json') });
    }
  }, true);
  const receipt = rejectsWith(root, 'UNMATCHED_POOL_EVIDENCE');
  assert.deepEqual(receipt.reasons.map(({ code, file, location, detail }) => ({ code, file, location, detail })),
    ['/factors/財', '/valuation/price'].map((detail, i) => ({
      code: 'UNMATCHED_POOL_EVIDENCE', file: FILES.pool,
      location: `/directions/0/candidates/0/research/fieldEvidence/${4 + i}`, detail,
    })));
});

test('RETURN when the four starting records agree on an alternate initial representative', t => {
  const { root } = fixture(t, ({ pool, seed, baseline, state }) => {
    const d = pool.directions[0];
    const { code, market } = d.candidates.find(c => c.code !== d.initialSeed);
    d.initialSeed = code;
    Object.assign(d.seed, { code, market });
    Object.assign(seed.directions[0], { code, market });
    Object.assign(baseline.directions[0], { code, market });
    state.directions[0].incumbent = code;
  }, true);
  const receipt = rejectsWith(root, 'R1_INITIAL_REPRESENTATIVE_MISMATCH');
  assert.deepEqual(receipt.reasons, [{
    code: 'R1_INITIAL_REPRESENTATIVE_MISMATCH', file: FILES.pool, location: '1', detail: '3231',
  }]);
});

test('missing package argument prints the current intake command', () => {
  const { status, stdout, stderr } = bytes();
  assert.equal(status, 2);
  assert.equal(stdout.length, 0);
  assert.equal(stderr.toString(), 'Usage: node scripts/imap/rotation-research-intake.mjs <package-directory>\n');
});

test('RETURN with all 40 missing and 40 unexpected R1 stocks for an internally consistent swapped roster', t => {
  const invented = r1.map((d, i) => ({
    ...d, originalRepresentativeCode: String(9000 + 2 * i),
    stocks: d.stocks.map((c, j) => ({ ...c, code: String(9000 + 2 * i + j) })),
  }));
  const receipt = rejectsWith(fixture(t, undefined, false, invented).root, 'R1_UNEXPECTED_STOCK');
  assert.deepEqual(receipt.roster, { directions: 20, stocks: 40 });
  assert.equal(receipt.reasons.filter(r => r.code === 'R1_MISSING_STOCK').length, 40);
  assert.equal(receipt.reasons.filter(r => r.code === 'R1_UNEXPECTED_STOCK').length, 40);
  assert.equal(receipt.reasons.filter(r => r.code === 'R1_INITIAL_REPRESENTATIVE_MISMATCH').length, 20);
  assert.equal(receipt.reasons.length, 100);
});

test('RETURN when a holding counter is filled before the dates are known', t => {
  const { root } = fixture(t, pack => {
    withPending(pack);
    pack.state.directions[0].eligibleHoldingSessions = 999;
    pack.pendingFields.rows = pack.pendingFields.rows.filter(r => !r.jsonPointer.endsWith('/eligibleHoldingSessions'));
  }, true);
  rejectsWith(root, 'HOLDING_SESSIONS_NOT_PENDING');
});

test('RETURN when a filled holding counter differs from the exact calendar with complete dates', t => {
  const { root } = fixture(t, ({ state }) => { state.directions[0].eligibleHoldingSessions = 2; });
  rejectsWith(root, 'HOLDING_SESSIONS_MISMATCH');
});

test('RETURN when the closed calendar bytes do not match its reference', t => {
  const { root } = fixture(t, ({ baseline, state }) => {
    baseline.calendarRef = { ...baseline.calendarRef, sha256: 'b'.repeat(64) };
    state.calendarRef = baseline.calendarRef;
  }, true);
  rejectsWith(root, 'HOLDING_CALENDAR_UNVERIFIED');
});

test('carry and U8 pin the intake reader, exact schemas, roster and valuation calendars', () => {
  const carry = carryImplementation(), engineering = engineeringManifest('c'.repeat(40));
  assert.equal(engineering.carryClosureSha256, carry.closureSha256);
  for (const { files } of [carry, engineering]) {
    const paths = new Set(files.map(file => file.path));
    for (const name of ['rotation-research-intake.mjs', 'rotation-research-intake-v1.schema.json',
      'rotation-research-intake-v2.schema.json', 'rotation-research-intake-r1.json']) {
      assert.ok(paths.has(`scripts/imap/${name}`));
    }
    assert.ok(paths.has(calendarPath));
    assert.ok(paths.has('docs/specs/imap/proposals/2027-calendar/2027.json'));
  }
  assert.equal(verifyEngineeringManifest(engineering).status, 'MATCH');
  assert.throws(() => verifyEngineeringManifest({ ...engineering,
    files: engineering.files.filter(f => f.path !== 'scripts/imap/rotation-research-intake-v2.schema.json') }), /ROTATION_MANIFEST_DRIFT/);
});

function peResponse(market, quotes, format = 'json', category = '全部產業') {
  const twse = market === 'TWSE';
  const fields = twse ? ['證券代號', '證券名稱', '收盤價', '殖利率(%)', '股利年度', '本益比', '股價淨值比', '財報年/季']
    : ['股票代號', '公司名稱', '本益比', '每股股利', '股利年度', '殖利率(%)', '股價淨值比', '財報年/季'];
  const data = quotes.map(([code, pe]) => twse
    ? [code, '示例公司', '101.00', '2.00', 115, pe, '1.30', '115/3']
    : [code, '示例公司', pe, '1.5', 115, '2.00', '1.30', '115Q3']);
  const title = twse ? '115年11月16日 個股日本益比、殖利率及股價淨值比'
    : `上櫃股票個股本益比 資料日期:115/11/16　產業類別:${category}`;
  if (format === 'html') {
    const showFields = twse ? fields : fields.slice(0, -1);
    const rows = data.map(row => `<tr>${row.slice(0, showFields.length).map(cell => `<td>${cell}</td>`).join('')}</tr>`);
    return `<!doctype html><table><thead><tr><th colspan="${showFields.length}">${title}</th></tr>
      <tr>${showFields.map(field => `<th>${field}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }
  return canonicalJson(twse ? { stat: 'OK', date: '20261116', title, selectType: 'ALL', fields, data, total: data.length }
    : { stat: 'ok', date: '20261116', tables: [{ title: '', fields, data, stkCategory: category, totalCount: data.length }] });
}

function v2Fixture(t, mutate = () => {}, afterReview = false) {
  return fixture(t, pack => {
    const { evidence, manifest, pool } = pack;
    const originalBytes = new Map();
    pack.originals = originalBytes;
    const archived = '2026-11-16T08:00:00Z';
    const register = (path, url, location = '第 1 頁', time = archived, data = canonicalJson(path)) => {
      const hash = sha256(data);
      originalBytes.set(hash, data);
      evidence.sources.push({ path, sha256: hash, url, publishedAt: null, firstObservedAt: time,
        fetchedAt: time, validUntil: until, invalidatedAt: null });
      return { path, sha256: hash, location };
    };
    const replaceTableBytes = (observation, data) => {
      const source = evidence.sources.find(item => item.path === observation.dailyTable.path);
      originalBytes.delete(source.sha256);
      source.sha256 = observation.dailyTable.sha256 = sha256(data);
      originalBytes.set(source.sha256, data);
      return source;
    };
    Object.assign(manifest, { version: 2, schema: 'imap.rotation-research-intake/v2', researchQuarter: '2026-Q4',
      valuationDate: '2026-11-16', valuationCutoff: at, valuationCalendars: [{ path: calendarPath, sha256: sha256(calendarBytes) }] });
    Object.assign(evidence, { version: 2, schema: 'imap.rotation-field-evidence/v2', marketObservations: [] });
    evidence.sources = evidence.sources.map(source => {
      originalBytes.set(source.sha256, canonicalJson(source.path));
      return { ...source, publishedAt: null, firstObservedAt: at, fetchedAt: at, validUntil: until, invalidatedAt: null };
    });
    const byUrl = new Map(evidence.sources.map(source => [source.url, source]));
    for (const row of evidence.rows) {
      const { directionId, code, field, value } = row;
      const direction = pool.directions[directionId - 1];
      const candidate = direction.candidates.find(stock => stock.code === code);
      const peer = direction.candidates.find(stock => stock.code !== code);
      const { path, sha256 } = byUrl.get(row.sourceUrl);
      const direct = () => ({ status: 'direct', originals: [{ path, sha256, location: '第 1 頁' }] });
      if (field === 'factors') row.disclosures = { 漲: direct(), 缺: direct() };
      if (field === 'catalyst') row.disclosures = { profitLink: direct() };
      if (field !== 'valuation') continue;
      if (directionId === 16) {
        row.value = { method: 'pb', comparable: true, quality: 'research', sources: value.sources, validUntil: until,
          bvps: { value: '12' }, pb: { mode: 'fixed', value: '1.2' } };
        continue;
      }
      const host = candidate.market === 'TWSE' ? 'https://www.twse.com.tw' : 'https://www.tpex.org.tw';
      const primary = candidate === direction.candidates[0];
      const peRoute = candidate.market === 'TWSE'
        ? '/rwd/zh/afterTrading/BWIBBU_d?date=20261116'
        : '/www/zh-tw/afterTrading/peQryDate?date=2026/11/16';
      const multiple = primary ? '12.63' : '15.00';
      const dailyTable = { ...register(`pe/${code}.json`, host + peRoute + '&response=json', `2026-11-16 / ${code}`,
        archived, peResponse(candidate.market, [[code, multiple]])),
        date: '2026-11-16', code, column: 'pe' };
      const closeOriginal = register(`close/${code}.html`, `${host}/daily-close`, `2026-11-16 / ${code}`);
      const rules = register(`pe-rules/${code}.pdf`, `${host}/pe-rules`);
      const appliedWindow = register(`pe-window/${code}.json`, `${host}/quarter-adoption`, code);
      const quarters = ['2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'].map(periodEnd => ({
        periodEnd, eps: '2', eligibleFrom: archived,
        original: register(`eps/${code}/${periodEnd}.pdf`, `https://mops.twse.com.tw/filing/${code}/${periodEnd}`, '每股盈餘列'),
      }));
      evidence.marketObservations.push({ directionId, code, market: candidate.market, date: '2026-11-16',
        dailyTable, closeOriginal, rowsFound: 1, close: primary ? '101' : '120', multiple,
        missingReason: null, denominator: { rules, appliedWindow, periodEnd: '2026-09-30',
          scope: 'consolidated', epsBasis: 'basic', companyActions: '無需調整', decimals: 2, rounding: 'half-up', quarters } });
      row.comparison = { peerCode: peer.code, peerMarket: peer.market, businessComparable: true,
        reason: '同類產品、都用合併財報與基本 EPS', reviewRef: candidate.reviewRefs[0] };
      Object.assign(value, { quality: 'research', eps: { value: '8', window: 'four-quarter', periodEnd: '2026-09-30', dilution: 'basic' },
        multiple: { value: primary ? '15.00' : '12.63', sourceTier: '同方向同業日表' } });
    }

    const code = pool.directions[0].candidates[0].code;
    const findRow = field => evidence.rows.find(row => row.code === code && row.field === field);
    const markDisclosure = (field, withProxy) => {
      const profit = field === 'profitLink';
      const row = findRow(profit ? 'catalyst' : 'factors');
      const issuer = `issuer-${code}.invalid`;
      const eventAnnouncement = profit ? register(`issuer/${code}/event.pdf`, `https://${issuer}/event.pdf`,
        '同案公告', '2026-10-15T02:00:00Z') : null;
      if (profit) row.value.sources.push({ label: '具名事件公告', url: `https://${issuer}/event.pdf`, validUntil: until });
      const from = profit ? '2026-10-15' : field === '漲' ? '2026-04-01' : '2026-07-01';
      const entrances = profit
        ? ['mops-conference', 'mops-material', 'mops-financial', 'issuer-conference', 'issuer-event']
        : ['mops-conference', 'mops-material', 'issuer-conference', 'issuer-product'];
      const queries = entrances.map(entrance => {
        const host = entrance.startsWith('mops-') ? 'mops.twse.com.tw' : issuer;
        return { entrance, from, through: '2026-11-17', queriedAt: at, conditions: `${code} 同業務或同事件`,
          result: withProxy && entrance === 'issuer-conference' ? 'read' : 'no-match',
          readback: register(`readback/${code}/${field}/${entrance}.html`, `https://${host}/${field}/${entrance}`, '查詢結果', at),
          originals: [] };
      });
      let original;
      if (withProxy) {
        original = register(`documents/${code}/${field}.pdf`, `https://${issuer}/documents/${field}.pdf`, '第 2 頁第 3 列', at);
        queries.find(query => query.entrance === 'issuer-conference').originals.push(original);
      }
      const variants = {
        漲: { kind: 'asp-change', formula: 'percent-change', unit: 'TWD / 件', result: '10/1',
          inputs: { previous: '20', current: '22', baseStart: '2026-05-01', baseEnd: '2026-06-30' } },
        缺: { kind: 'full-utilization', formula: 'as-published', unit: '%', result: '100/1',
          inputs: { percent: '100', capacityBasis: '具名產線額定月產能' } },
        profitLink: { kind: 'event-milestone', formula: 'as-published', unit: 'date', result: '2026-12',
          inputs: { milestone: 'acceptance', timing: 'planned', date: '2026-12', recognitionBasis: null } },
      };
      if (profit) row.value.profitLink = false;
      else row.value[field].level = withProxy ? 0.5 : 0;
      row.disclosures[field] = { status: 'official-not-disclosed', reason: '必查入口已讀回',
        issuerHost: issuer, scope: profit ? '具名事件' : '與 R1 業務定義相同的產品線',
        reviewRef: { ...pool.directions[0].candidates[0].reviewRefs[0] }, queries, recheck: { date: until, trigger: '下次法說' },
        proxy: withProxy ? { ...variants[field], original, periodStart: '2026-07-01', periodEnd: profit ? until : '2026-09-30' } : null,
        ...(eventAnnouncement ? { eventAnnouncement } : {}) };
      return row.disclosures[field];
    };
    const context = { ...pack, code, findRow, markDisclosure, register, replaceTableBytes };
    if (!afterReview) mutate(context);
    for (const { directionId, candidates } of pool.directions) {
      for (const candidate of candidates) {
        const rows = evidence.rows.filter(row => row.directionId === directionId && row.code === candidate.code);
        const review = { schema: 'imap.rotation-intake-independent-review/v2', reviewer: '獨立覆核人',
          reviewedAt: candidate.research.reviewAvailableAt, directionId, code: candidate.code, market: candidate.market,
          researchCommit, sliceSha256: candidate.researchSliceRef.sha256,
          groups: Object.fromEntries(rows.map(row => [row.field, intakeV2ReviewDigest(manifest, evidence, row)])) };
        const data = canonicalJson(review);
        const reviewRef = candidate.reviewRefs[0];
        const priorSha = reviewRef.sha256;
        reviewRef.sha256 = sha256(data);
        originalBytes.set(reviewRef.sha256, data);
        for (const row of rows) {
          for (const disclosure of Object.values(row.disclosures ?? {})) {
            if (disclosure.reviewRef?.sha256 === priorSha) disclosure.reviewRef.sha256 = reviewRef.sha256;
          }
        }
      }
    }
    if (afterReview) mutate(context);
  }, true);
}

test('v2 accepts four direct fields and recomputes the R1 official PE benchmark; read-only and byte stable', t => {
  const { root } = v2Fixture(t);
  const snapshot = () => {
    const fileNames = readdirSync(root).filter(name => name !== 'originals');
    fileNames.push(...readdirSync(join(root, 'originals')).map(name => `originals/${name}`));
    return fileNames.sort().map(path => [path, readFileSync(join(root, path))]);
  };
  const before = snapshot();
  const first = bytes(root), second = bytes(root);
  assert.equal(first.status, 0, first.stderr.toString() || JSON.stringify(JSON.parse(first.stdout).reasons.slice(0, 20)));
  assert.equal(second.status, 0);
  assert.deepEqual(second.stdout, first.stdout);
  assert.deepEqual(snapshot(), before);
  const receipt = JSON.parse(first.stdout);
  const key = `1/${r1[0].stocks[0].code}`;
  assert.equal(receipt.schema, 'imap.rotation-research-intake-receipt/v2');
  assert.equal(receipt.missingEvidence.uncovered, 0);
  assert.deepEqual(receipt.disclosures[key], { 漲: { status: 'direct', points: 7 }, 缺: { status: 'direct', points: 8 },
    profitLink: { status: 'direct', points: 6 } });
  assert.deepEqual(receipt.valuations[key], { cutoff: at, date: '2026-11-16', peerCode: r1[0].stocks[1].code,
    peerMarket: r1[0].stocks[1].market, epsPeriodEnd: '2026-09-30', quality: 'research', comparable: true,
    eligibleSamples: 1, multiple: '15.00', benchmarkPrice: '120/1', upsidePctAtObservation: '1900/101' });
  console.log(`v2 PASS, identical receipts and unchanged input bytes, SHA256 ${sha256(first.stdout)}`);
});

test('v2 accepts only the approved proxy scores; complete searches without proxy score zero', t => {
  for (const withProxy of [true, false]) {
    let key;
    const { root } = v2Fixture(t, ({ markDisclosure, code }) => {
      key = `1/${code}`;
      for (const field of ['漲', '缺', 'profitLink']) markDisclosure(field, withProxy);
    });
    const receipt = checkResearchIntake(root);
    assert.equal(receipt.result, 'PASS', JSON.stringify(receipt.reasons.slice(0, 20)));
    const { 漲, 缺, profitLink } = receipt.disclosures[key];
    assert.deepEqual([漲.points, 缺.points, profitLink.points], withProxy ? [7, 8, 0] : [0, 0, 0]);
    for (const item of [漲, 缺, profitLink]) assert.equal(item.message, withProxy ? '代理值' : '已查官方原件，未見所需資訊');
  }
});

test('v2 PASS_PENDING uses the existing pending sidecar', t => {
  const { root } = v2Fixture(t, ({ pool, pendingFields }) => {
    pool.directions[0].candidates[0].validity = null;
    pendingFields.rows.push({ file: FILES.pool, jsonPointer: '/directions/0/candidates/0/validity',
      reason: '待核生效期', owner: '研究', expectedBy: '確認生效期' });
  });
  const receipt = checkResearchIntake(root);
  assert.equal(receipt.result, 'PASS_PENDING', JSON.stringify(receipt.reasons));
  assert.equal(receipt.pendingFields.length, 1);
});

function reportMissingPe(evidence, stock) {
  Object.assign(stock, { multiple: null, denominator: null, missingReason: '官方日表沒有可用倍數' });
  for (const row of evidence.rows.filter(row => row.directionId === stock.directionId && row.field === 'valuation')) {
    row.value = { method: 'none', comparable: false, quality: null, reason: '缺同窗估值', sources: row.value.sources, validUntil: until };
  }
}

for (const { name, archivedRows, count } of [
  { name: 'official N/A', archivedRows: peer => [[peer.code, '-']], count: 1 },
  { name: 'a stock absent from the official table', archivedRows: () => [['1101', '15.00']], count: 0 },
]) {
  test(`v2 keeps ${name} as not comparable with zero samples`, t => {
    let key;
    const { root } = v2Fixture(t, ({ evidence, code, replaceTableBytes }) => {
      key = `1/${code}`;
      const peer = evidence.marketObservations.find(row => row.directionId === 1 && row.code !== code);
      replaceTableBytes(peer, peResponse(peer.market, archivedRows(peer)));
      peer.rowsFound = count;
      reportMissingPe(evidence, peer);
    });
    const receipt = checkResearchIntake(root);
    assert.equal(receipt.result, 'PASS', JSON.stringify(receipt.reasons));
    assert.equal(receipt.valuations[key].comparable, false);
    assert.equal(receipt.valuations[key].eligibleSamples, 0);
    assert.equal(receipt.valuations[key].upsidePctAtObservation, null);
    assert.equal(receipt.valuations[key].points, 0);
  });
}

test('v2 RETURN when the official table shows 15.00 but the independently reviewed submission claims N/A', t => {
  let key;
  const { root } = v2Fixture(t, ({ evidence, code }) => {
    key = `1/${code}`;
    const peer = evidence.marketObservations.find(row => row.directionId === 1 && row.code !== code);
    reportMissingPe(evidence, peer);
  });
  const receipt = rejectsWith(root, 'VALUATION_OFFICIAL_ROW_MISMATCH');
  assert.deepEqual(receipt.reasons.find(reason => reason.code === 'VALUATION_OFFICIAL_ROW_MISMATCH').detail,
    { rowsFound: 1, multiple: '15.00' });
  assert.equal(receipt.valuations[key], undefined);
});

test('v2 reads the original HTML tables of both exchanges', t => {
  const { root } = v2Fixture(t, ({ evidence, replaceTableBytes }) => {
    for (const market of ['TWSE', 'TPEx']) {
      const stock = evidence.marketObservations.find(item => item.market === market);
      const source = replaceTableBytes(stock, peResponse(market, [[stock.code, stock.multiple]], 'html'));
      source.url = source.url.replace('response=json', 'response=html');
    }
  });
  const receipt = checkResearchIntake(root);
  assert.equal(receipt.result, 'PASS', JSON.stringify(receipt.reasons));
});

for (const { market, format, category, selector } of [
  { market: 'TWSE', format: 'html', selector: '01' },
  { market: 'TWSE', format: 'html', selector: 'ALL' },
  { market: 'TWSE', format: 'json', selector: '01' },
  { market: 'TPEx', format: 'html', category: '食品工業' },
  { market: 'TPEx', format: 'json', category: '食品工業' },
]) {
  test(`v2 RETURN for a missing row in a table without full-market evidence: ${market} ${format} ${category ?? selector}`, t => {
    const { root } = v2Fixture(t, ({ evidence, replaceTableBytes }) => {
      const stock = evidence.marketObservations.find(item => item.market === market);
      const otherCode = market === 'TWSE' ? '1101' : '1240';
      const source = replaceTableBytes(stock, peResponse(market, [[otherCode, '15.00']], format, category));
      source.url = source.url.replace('response=json', `response=${format}`);
      if (selector) source.url += `&selectType=${selector}`;
      stock.rowsFound = 0;
      reportMissingPe(evidence, stock);
    });
    rejectsWith(root, 'VALUATION_TABLE_SCOPE_INSUFFICIENT');
  });
}

for (const format of ['html', 'json']) {
  test(`v2 accepts an absent stock in a TPEx ${format} table marked all industries`, t => {
    let key;
    const { root } = v2Fixture(t, ({ evidence, replaceTableBytes }) => {
      const stock = evidence.marketObservations.find(item => item.market === 'TPEx');
      key = `${stock.directionId}/${stock.code}`;
      const source = replaceTableBytes(stock, peResponse(stock.market, [['1240', '15.00']], format));
      source.url = source.url.replace('response=json', `response=${format}`);
      stock.rowsFound = 0;
      reportMissingPe(evidence, stock);
    });
    const receipt = checkResearchIntake(root);
    assert.equal(receipt.result, 'PASS', JSON.stringify(receipt.reasons));
    assert.equal(receipt.valuations[key].comparable, false);
  });
}

test('v2 accepts an explicit missing multiple in a stock row covered by a partial industry table', t => {
  const { root } = v2Fixture(t, ({ evidence, replaceTableBytes }) => {
    const stock = evidence.marketObservations.find(item => item.market === 'TPEx');
    const source = replaceTableBytes(stock, peResponse(stock.market, [[stock.code, 'N/A']], 'html', '半導體業'));
    source.url = source.url.replace('response=json', 'response=html');
    reportMissingPe(evidence, stock);
  });
  const receipt = checkResearchIntake(root);
  assert.equal(receipt.result, 'PASS', JSON.stringify(receipt.reasons));
});

const valuationNegatives = [
  ['observations come from another day', ({ evidence }) => { evidence.marketObservations[1].date = '2026-11-13'; }, 'VALUATION_DATE_MISMATCH'],
  ['two valid windows end in different quarters', ({ evidence }) => {
    const denominator = evidence.marketObservations[1].denominator;
    denominator.periodEnd = '2026-06-30';
    ['2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30'].forEach((date, i) => { denominator.quarters[i].periodEnd = date; });
  }, 'VALUATION_EPS_WINDOW_MISMATCH'],
  ['the peer is the target', ({ code, findRow }) => { findRow('valuation').comparison.peerCode = code; }, 'VALUATION_PEER_UNVERIFIED'],
  ['the window adoption original is missing', ({ evidence }) => { evidence.marketObservations[1].denominator.appliedWindow.path = 'missing.html'; },
    'VALUATION_DENOMINATOR_UNVERIFIED'],
  ['official rounding disagrees with the submitted PE', ({ evidence }) => { evidence.marketObservations[0].denominator.rounding = 'truncate'; },
    'VALUATION_MULTIPLE_RECOMPUTE'],
  ['published precision disagrees', ({ evidence }) => { evidence.marketObservations[1].multiple = '15'; }, 'VALUATION_MULTIPLE_RECOMPUTE'],
  ['valuation expiry exceeds the life of an official input', ({ evidence }) => {
    const path = evidence.marketObservations[1].dailyTable.path;
    evidence.sources.find(source => source.path === path).validUntil = '2026-11-30';
  }, 'VALUATION_OUTLASTS_ORIGINAL'],
  ['positive comparable valuation uses a discounted multiple', ({ findRow }) => { findRow('valuation').value.multiple.value = '14.00'; },
    'VALUATION_EXPECTED_PEER_MULTIPLE'],
  ['projected EPS uses an invalid decimal representation', ({ findRow }) => { findRow('valuation').value.eps.value = '08'; },
    'VALUATION_EXPECTED_PEER_MULTIPLE'],
  ['official table has a duplicate row', ({ evidence }) => { evidence.marketObservations[0].rowsFound = 2; }, 'VALUATION_DAILY_ROW_INVALID'],
  ['locked cutoff is before the matching session closed', ({ manifest }) => { manifest.valuationCutoff = '2026-11-16T05:29:59Z'; },
    'VALUATION_DATE_MISMATCH'],
  ['nonfinancial valuation omits the peer comparison', ({ findRow }) => { delete findRow('valuation').comparison; }, 'VALUATION_PEER_UNVERIFIED'],
  ['financial factor has no original', ({ findRow }) => { Object.assign(findRow('factors').value.財, { level: 0, sources: [] }); },
    'V2_REQUIRED_FACTOR_ORIGINAL'],
  ['original event evidence is absent despite a profit proxy', ({ markDisclosure, findRow }) => {
    markDisclosure('profitLink', true);
    const value = findRow('catalyst').value;
    Object.assign(value, { event: false, dated: false, profitLink: false });
  }, 'DISCLOSURE_EVENT_UNVERIFIED'],
];
for (const [name, mutate, reason] of valuationNegatives) {
  test(`v2 RETURN when ${name}`, t => rejectsWith(v2Fixture(t, mutate).root, reason));
}

const disclosureNegatives = [
  ['a required entrance has no readback', disclosure => disclosure.queries.pop(), 'DISCLOSURE_QUERY_INCOMPLETE'],
  ['the MOPS conference readback is reused as a material announcement', disclosure => {
    const [conference, material] = disclosure.queries;
    material.readback = conference.readback;
  }, 'DISCLOSURE_QUERY_UNVERIFIED'],
  ['a required entrance has an unread result', disclosure => { disclosure.queries[3].result = 'error'; }, 'SCHEMA_INVALID'],
  ['the earlier ASP base quarter was skipped', disclosure => { disclosure.queries[0].from = '2026-07-01'; }, 'DISCLOSURE_QUERY_INCOMPLETE'],
  ['the indexed proxy SHA differs', disclosure => { disclosure.proxy.original.sha256 = 'f'.repeat(64); }, 'DISCLOSURE_PROXY_UNVERIFIED'],
  ['the proxy original is not supplied', (disclosure, pack) => { pack.originals.delete(disclosure.proxy.original.sha256); }, 'ORIGINAL_SHA_MISMATCH'],
  ['the proxy original bytes changed', (disclosure, pack) => { pack.originals.set(disclosure.proxy.original.sha256, '改過的原件'); }, 'ORIGINAL_SHA_MISMATCH'],
  ['an original has expired', (disclosure, { evidence }) => {
    evidence.sources.find(source => source.path === disclosure.proxy.original.path).validUntil = '2026-11-16';
  }, 'DISCLOSURE_QUERY_UNVERIFIED'],
  ['an original version was invalidated', (disclosure, { evidence }) => {
    evidence.sources.find(source => source.path === disclosure.proxy.original.path).invalidatedAt = at;
  }, 'DISCLOSURE_QUERY_UNVERIFIED'],
  ['the proxy math disagrees', disclosure => { disclosure.proxy.result = '11/1'; }, 'DISCLOSURE_PROXY_UNVERIFIED'],
  ['a proxy is submitted as a full score', (_, { findRow }) => { findRow('factors').value.漲.level = 1; }, 'DISCLOSURE_POINTS_MISMATCH'],
  ['the independent review is for different bytes', disclosure => { disclosure.reviewRef.sha256 = 'f'.repeat(64); }, 'DISCLOSURE_REVIEW_UNVERIFIED'],
  ['the scheduled recheck has passed', disclosure => { disclosure.recheck.date = '2026-11-16'; }, 'DISCLOSURE_RECHECK_REQUIRED'],
];
for (const [name, mutate, reason] of disclosureNegatives) {
  test(`v2 RETURN when ${name}`, t => {
    const { root } = v2Fixture(t, pack => mutate(pack.markDisclosure('漲', true), pack));
    rejectsWith(root, reason);
  });
}

const reviewNegatives = [
  ['a day table locator and URL were changed after review', ({ evidence }) => {
    const dailyTable = evidence.marketObservations[0].dailyTable;
    dailyTable.location = '2026-11-13 / 3231';
    evidence.sources.find(source => source.path === dailyTable.path).url = 'https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date=20261113';
  }],
  ['official precision and the submitted displayed number were changed after review', ({ evidence }) => {
    const target = evidence.marketObservations[0];
    target.multiple = '13';
    target.denominator.decimals = 0;
    evidence.rows.find(row => row.code === '2382' && row.field === 'valuation').value.multiple.value = '13';
  }],
  ['the EPS originals were replaced by the peer’s after review', ({ evidence }) => {
    const [target, peer] = evidence.marketObservations;
    target.denominator.quarters.forEach((quarter, i) => { quarter.original = peer.denominator.quarters[i].original; });
  }],
];
for (const [name, mutate] of reviewNegatives) {
  test(`v2 RETURN when ${name}`, t => {
    rejectsWith(v2Fixture(t, mutate, true).root, 'V2_REVIEW_RECEIPT_MISMATCH');
  });
}

test('v2 RETURN when direct judgment and original use different versions of one URL', t => {
  const { root } = v2Fixture(t, ({ findRow, register }) => {
    const row = findRow('factors');
    const source = row.value.漲.sources[0];
    const newer = register('versions/newer.pdf', source.url);
    row.value.漲.sources = [{ ...source, internalRef: newer.path }];
  });
  rejectsWith(root, 'DIRECT_ORIGINAL_UNVERIFIED');
});

test('v2 RETURN when a direct original was acquired after the review but before asOf', t => {
  const { root } = v2Fixture(t, ({ manifest, findRow, register }) => {
    manifest.asOf = '2026-11-17T02:00:00Z';
    const row = findRow('factors');
    const laterUrl = 'https://research.invalid/evidence/after-review.pdf';
    row.disclosures.漲.originals = [register('versions/after-review.pdf', laterUrl, '第 1 頁', '2026-11-17T01:00:00Z')];
    row.value.漲.sources = [{ label: '事後取得原件', url: laterUrl, validUntil: until }];
  });
  rejectsWith(root, 'DIRECT_ORIGINAL_UNVERIFIED');
});

test('v2 RETURN when a positive multiple and close lack the denominator, even if both values project none', t => {
  const { root } = v2Fixture(t, ({ evidence }) => {
    Object.assign(evidence.marketObservations[1], { denominator: null, missingReason: '原件未交' });
    for (const row of evidence.rows.filter(row => row.directionId === 1 && row.field === 'valuation')) {
      row.value = { method: 'none', comparable: false, quality: null, reason: '原件未交', sources: [], validUntil: until };
    }
  });
  rejectsWith(root, 'VALUATION_DENOMINATOR_UNVERIFIED');
});

test('v2 RETURN when a URL fragment relabels the same MOPS query bytes as a different entrance', t => {
  const { root } = v2Fixture(t, ({ evidence, markDisclosure }) => {
    const [conference, material] = markDisclosure('漲', true).queries;
    const source = evidence.sources.find(item => item.path === conference.readback.path);
    const sameBytes = { ...source, path: 'readback/mops-material-alias.html', url: source.url + '#material' };
    evidence.sources.push(sameBytes);
    material.readback = { ...conference.readback, path: sameBytes.path };
  });
  rejectsWith(root, 'DISCLOSURE_QUERY_UNVERIFIED');
});

for (const alias of ['fragment', 'different-path', 'query-order']) {
  test(`v2 RETURN when MOPS query readback is relabeled through ${alias} and whitespace`, t => {
    const { root } = v2Fixture(t, ({ evidence, markDisclosure, register, originals }) => {
      const [conference, material] = markDisclosure('漲', true).queries;
      const source = evidence.sources.find(item => item.path === conference.readback.path);
      const body = originals.get(source.sha256);
      let aliasedUrl = `${source.url}#material`;
      let aliasedBody = `\r\n\t${body}\r\n`;
      if (alias === 'different-path') aliasedUrl = `${source.url}/material`;
      if (alias === 'query-order') {
        source.url += '?stock=3231&quarter=3';
        aliasedUrl = source.url.split('?')[0] + '?quarter=3&stock=3231#material';
        aliasedBody = '<html><body>另一份回覆</body></html>';
      }
      material.readback = register('readback/relabelled-material.html', aliasedUrl, '重大訊息查詢', at, aliasedBody);
      assert.notEqual(material.readback.sha256, conference.readback.sha256);
    });
    rejectsWith(root, 'DISCLOSURE_QUERY_UNVERIFIED');
  });
}

test('v2 RETURN when an entrance reports read but omits the originals it found', t => {
  const { root } = v2Fixture(t, ({ markDisclosure }) => {
    const productQuery = markDisclosure('漲', true).queries.find(query => query.entrance === 'issuer-product');
    productQuery.result = 'read';
  });
  rejectsWith(root, 'DISCLOSURE_QUERY_UNVERIFIED');
});

test('v2 RETURN when the closing price source is submitted as a PE table showing N/A', t => {
  const { root } = v2Fixture(t, ({ evidence }) => {
    const sample = evidence.marketObservations[1];
    sample.dailyTable = { ...sample.dailyTable, ...sample.closeOriginal };
    Object.assign(sample, { multiple: null, denominator: null, missingReason: '日表 N/A' });
    for (const row of evidence.rows.filter(row => row.directionId === 1 && row.field === 'valuation')) {
      row.value = { method: 'none', comparable: false, quality: null, reason: '缺同窗估值', sources: row.value.sources, validUntil: until };
    }
  });
  rejectsWith(root, 'VALUATION_OFFICIAL_TABLE_UNVERIFIED');
});

test('v2 RETURN when closing-price bytes are attached under the genuine PE endpoint', t => {
  const { root } = v2Fixture(t, ({ evidence, originals, replaceTableBytes }) => {
    const sample = evidence.marketObservations[1];
    replaceTableBytes(sample, originals.get(sample.closeOriginal.sha256));
    reportMissingPe(evidence, sample);
  });
  rejectsWith(root, 'VALUATION_OFFICIAL_TABLE_UNVERIFIED');
});

test('v2 RETURN when the original table has two rows for the same stock', t => {
  const { root } = v2Fixture(t, ({ evidence, replaceTableBytes }) => {
    const sample = evidence.marketObservations[1];
    const row = [sample.code, sample.multiple];
    replaceTableBytes(sample, peResponse(sample.market, [row, row]));
  });
  rejectsWith(root, 'VALUATION_OFFICIAL_ROW_MISMATCH');
});

for (const [name, mutate] of [
  ['the actual PE table URL names a different session', ({ evidence }) => {
    const table = evidence.marketObservations[1].dailyTable;
    const source = evidence.sources.find(item => item.path === table.path);
    source.url = source.url.replace('20261116', '20261113');
  }],
  ['the PE table locator names a different stock', ({ evidence }) => {
    evidence.marketObservations[1].dailyTable.code = evidence.marketObservations[0].code;
  }],
]) {
  test(`v2 RETURN when ${name}`, t => {
    rejectsWith(v2Fixture(t, mutate).root, 'VALUATION_OFFICIAL_TABLE_UNVERIFIED');
  });
}

test('v2 RETURN when reciprocal comparisons disagree about the same two businesses', t => {
  const { root } = v2Fixture(t, ({ findRow }) => {
    const row = findRow('valuation');
    row.comparison.businessComparable = false;
    row.value = { method: 'none', comparable: false, quality: null, reason: '業務不可比', sources: row.value.sources, validUntil: until };
  });
  rejectsWith(root, 'VALUATION_BUSINESS_COMPARISON_MISMATCH');
});

test('v2 RETURN when a reviewer signs before the reviewed research slice exists', t => {
  const { root } = v2Fixture(t, ({ manifest, pool }) => {
    manifest.asOf = '2026-11-17T02:00:00Z';
    const research = pool.directions[0].candidates[0].research;
    research.producedAt = research.availableAt = '2026-11-17T01:00:00Z';
  });
  rejectsWith(root, 'V2_REVIEW_RECEIPT_MISMATCH');
});

for (const fields of [
  ['reviewRefs'],
  ['research/reviewAvailableAt', 'research/availableAt', 'research/fieldEvidence/3/reviewRef'],
]) {
  test(`v2 PASS_PENDING with previously allowed incomplete ordinary reviews: ${fields.join(', ')}`, t => {
    const { root } = v2Fixture(t, ({ pool, pendingFields }) => {
      const candidate = pool.directions[15].candidates[0];
      candidate.research.status = 'pending';
      candidate.research.missingFields = ['審查引用或時間待彙整'];
      for (const field of fields) {
        const keys = field.split('/');
        const parent = keys.slice(0, -1).reduce((node, key) => node[key], candidate);
        parent[keys.at(-1)] = null;
        pendingFields.rows.push({ file: FILES.pool, jsonPointer: `/directions/15/candidates/0/${field}`,
          reason: '待彙整已取得的覆核收據', owner: '研究', expectedBy: '覆核完成後' });
      }
    }, true);
    const receipt = checkResearchIntake(root);
    assert.equal(receipt.result, 'PASS_PENDING', JSON.stringify(receipt.reasons));
    assert.equal(receipt.pendingFields.length, fields.length);
  });
}


// Invented values and evidence in the JC-103 package shape. Public roster IDs
// are used solely to exercise the same intake verifier that enforces R1.
function rotationV2Fixture(t, { riseProxy = true, shortageProxy = true, profitProxy = true,
  author = '示例作者', changeIntake = () => {}, changeEvidence = () => {} } = {}) {
  const roster = r1[0].stocks;
  const code = roster[0].code;
  let bindQualification;
  const f = admissionFixture(t, f => {
    const direction = f.pool.directions[0], target = direction.candidates[0];
    const pack = v2Fixture(t, ({ pool, markDisclosure, findRow, pendingFields, evidence, replaceTableBytes }) => {
      findRow('factors').value.財.level = 1;
      if (shortageProxy) markDisclosure('缺', true);
      markDisclosure('漲', riseProxy);
      if (profitProxy) markDisclosure('profitLink', true);
      changeEvidence({ findRow, evidence, replaceTableBytes });
      const slice = JSON.parse(readFileSync(join(f.root, target.researchSliceRef.path)));
      const revised = Object.fromEntries(['factors', 'valuation', 'catalyst', 'headlineTemplate'].map(field => [field, findRow(field).value]));
      Object.assign(slice, revised, { author, schema: 'imap.rotation-research-slice/TEST-v2' });
      Object.assign(slice.direction, revised);
      const ref = f.save(target.researchSliceRef.path, slice);
      const packaged = pool.directions[0].candidates[0];
      changeIntake(packaged, pendingFields);
      Object.assign(target, { researchSliceRef: ref });
      packaged.researchSliceRef = { ...ref, path: `slices/${code}.json` };
      for (const item of [target, packaged]) {
        const ref = item.researchSliceRef;
        Object.assign(item.research, { researchVersionSha: ref.sha256, factorsRef: ref,
          valuationInputsRef: ref, catalystRef: ref, headlineTemplateRef: ref,
          locator: { ...item.research.locator, artifactRef: ref } });
        for (const field of item.research.fieldEvidence) {
          Object.assign(field, { valueRef: ref, locator: { ...field.locator, artifactRef: ref } });
        }
      }
    });
    const receipt = checkResearchIntake(pack.root);
    assert.ok(['PASS', 'PASS_PENDING'].includes(receipt.result), JSON.stringify(receipt.reasons));
    const directory = join(f.root, 'intake');
    cpSync(pack.root, directory, { recursive: true });
    const read = file => readFileSync(join(directory, file));
    const manifest = read('manifest.json'), evidence = read('field-evidence.json');
    const packaged = JSON.parse(read(FILES.pool)).directions[0].candidates[0];
    const original = ref => ({ path: `intake/originals/${ref.sha256}.bin`, sha256: ref.sha256 });
    const archivedReview = original(packaged.reviewRefs[0]);
    target.reviewRefs = [archivedReview];
    Object.assign(target.research, { reviewAvailableAt: at, availableAt: at,
      approvedAt: at, effectiveFrom: at });
    for (const bound of target.research.fieldEvidence) {
      const entry = packaged.research.fieldEvidence.find(e => e.jsonPointer === bound.jsonPointer);
      Object.assign(bound, { rawRef: original(entry.rawRef), reviewRef: archivedReview,
        sourceAvailableAt: at, observedAt: at, firstObservedAt: at, fetchedAt: at, validFrom: at });
    }
    const researchScoring = {
      fieldEvidenceRef: { path: 'intake/field-evidence.json', sha256: sha256(evidence) },
      valuationSources: { valuePointer: '/rows/1/value', targetObservationPointer: '/marketObservations/0',
        peerObservationPointer: '/marketObservations/1' },
      disclosures: [
        { field: '漲', status: riseProxy ? 'proxy' : 'no-proxy', points: riseProxy ? 7 : 0,
          sourcePointer: `/rows/0/disclosures/漲/${riseProxy ? 'proxy/original' : 'queries'}` },
        { field: '缺', status: shortageProxy ? 'proxy' : 'direct', points: 8,
          sourcePointer: `/rows/0/disclosures/缺/${shortageProxy ? 'proxy/original' : 'originals'}` },
        { field: 'profitLink', status: profitProxy ? 'proxy' : 'direct', points: profitProxy ? 0 : 6,
          sourcePointer: `/rows/2/disclosures/profitLink/${profitProxy ? 'proxy/original' : 'originals'}` },
      ],
    };
    const intakeManifestRef = { path: 'intake/manifest.json', sha256: sha256(manifest) };
    bindQualification = changes => ({ schema: 'imap.rotation-qualification/TEST-v2', availableAt: at,
      financialFactor: '1', upsidePct: '1900/101', intakeManifestRef, researchScoring, ...changes });
  }, useR1Roster);
  const day = (changes, closeScore = '51', unavailable = []) => f.day('2026-11-17', { scores: { [code]: closeScore }, unavailable,
    qualificationChanges: { [code]: bindQualification(changes) } });
  return { f, code, day, bindQualification };
}

test('v2 intake → U3/U4 → assembly adds 7 to 46 and keeps exact 1900/101; direct profit alone adds 6', t => {
  for (const [riseProxy, profitProxy, total, seat, catalyst] of [
    [false, true, 46, 'watch', 14], [true, true, 53, 'priority', 14], [true, false, 59, 'priority', 20],
  ]) {
    const { f, code, day, bindQualification } = rotationV2Fixture(t, { riseProxy, profitProxy });
    const batch = day();
    const assessment = batch.result.selection.value.directions[0].candidates.find(c => c.code === code);
    assert.equal(assessment.newWinnerEligible, true);
    assert.equal(assessment.score.exact, '51/1');
    const output = assemble(f.request(batch)).assembled.value.directions[0];
    assert.equal(output.scores.total, total);
    assert.equal(output.details.seat, seat);
    assert.equal(output.scores.breakdown.缺, 8);
    assert.equal(output.scores.breakdown.漲, riseProxy ? 7 : 0);
    assert.equal(output.scores.breakdown.catalyst, catalyst);
    assert.deepEqual(output.valuation.upsidePct, { exact: '1900/101', display: '18.81' });
    assert.deepEqual(output.researchScoring, bindQualification().researchScoring);
    const { fieldEvidenceRef, disclosures, valuationSources } = output.researchScoring;
    const evidence = JSON.parse(readFileSync(join(f.root, fieldEvidenceRef.path)));
    const resolvePointer = pointer => pointer.slice(1).split('/').reduce((node, key) => node[key], evidence);
    for (const { sourcePointer } of disclosures) assert.ok(resolvePointer(sourcePointer));
    assert.equal(resolvePointer(valuationSources.valuePointer).multiple.value, '15.00');
    assert.equal(resolvePointer(valuationSources.targetObservationPointer).code, code);
    assert.equal(resolvePointer(valuationSources.peerObservationPointer).code, r1[0].stocks[1].code);
    console.log(`TEST/SYNTHETIC v2 total=${total} seat=${seat} catalyst=${catalyst} upside=1900/101 rotation=51/1`);
  }
});

test('JC-105 shows +7 on both collapsed layouts and counts only priority seats with a bonus', t => {
  for (const riseProxy of [false, true]) {
    const { f, day } = rotationV2Fixture(t, { riseProxy, shortageProxy: false });
    const request = f.request(day());
    const html = pageRotationFiles(request)['index.html'];
    const output = process.env.JC105_FIXTURE_DIR;
    if (output) writeFileSync(join(output, riseProxy ? 'index.html' : 'without-rise-proxy.html'), html);
    const { window } = new JSDOM(html);
    t.after(() => window.close());
    const { document } = window;
    assert.equal(document.querySelectorAll('.direction-card').length, 20);
    const expectedScore = riseProxy ? '53 分 含代理加分 +7 分' : '46 分';
    const expectedSeat = riseProxy ? '優先研究席 含代理加分 +7 分' : '條件追蹤席';
    for (const layout of ['.direction-cards', '.direction-table']) {
      const view = document.querySelector(layout);
      const row = view.querySelector('[data-direction-id="1"]');
      assert.equal(row.querySelector('details').open, false);
      assert.equal(row.querySelector('[data-metric="score"]').textContent, expectedScore);
      assert.equal(row.querySelector('[data-seat]').textContent, expectedSeat);
      const priority = [...view.querySelectorAll('[data-seat="priority"]')];
      assert.ok(priority.some(seat => !seat.querySelector('.proxy-bonus')));
      assert.equal(priority.filter(seat => seat.querySelector('.proxy-bonus')).length, Number(riseProxy));
      assert.match(document.querySelector('h1').textContent, new RegExp(`${priority.length} 個方向`));
      assert.equal(document.querySelector('#priority-proxy-count').textContent, `其中 ${Number(riseProxy)} 席含代理加分`);
      const detail = row.querySelector('details');
      assert.match(detail.textContent, riseProxy ? /代理值・產品類別均價.*7 分/s : /已查官方原件，未見所需資訊.*0 分/s);
      if (!riseProxy) assert.match(detail.textContent, /各入口都查過 2026-04-01 至 2026-11-17/);
      assert.match(detail.textContent, /獲利連結.*代理值.*0 分.*預計驗收 2026-12/s);
      assert.match(detail.textContent, /研究基準・同業本益比.*15\.00 倍.*2026-11-16.*近四季 EPS 截至 2026-09-30/s);
      assert.match(detail.textContent, /基準價 120(?:\.00)? 元/);
      assert.ok(detail.querySelector('a[href*="afterTrading"]'));
    }
    assert.doesNotMatch(html, /fieldEvidenceRef|sourcePointer|intake\/field-evidence|獨立覆核人/);
    console.log(`TEST/SYNTHETIC ${expectedScore} ｜ ${expectedSeat} ｜ ${document.querySelector('#priority-proxy-count').textContent}`);
  }
});

test('JC-105 partial publication reads back the reviewed alternative proxies together and leaves the pending card empty', async t => {
  const { f, day } = rotationV2Fixture(t, { changeEvidence: ({ findRow, evidence }) => {
    const factors = findRow('factors');
    const { 漲, 缺 } = factors.disclosures;
    Object.assign(漲.proxy, { kind: 'announced-increase', formula: 'as-published', unit: '%', inputs: { percent: '10' } });
    Object.assign(缺.proxy, { kind: 'lead-time-delta', formula: 'difference-in-weeks', unit: 'week', result: '4/1',
      inputs: { previousWeeks: '4', currentWeeks: '8' } });
    const event = findRow('catalyst').disclosures.profitLink.proxy;
    Object.assign(event, { result: '2026-10',
      inputs: { milestone: 'recognition', timing: 'actual', date: '2026-10', recognitionBasis: 'revenue' } });
    const source = proxy => evidence.sources.find(item => item.path === proxy.original.path);
    const rise = source(漲.proxy), shortage = source(缺.proxy), profit = source(event);
    rise.url += '#review=%2Ftmp%2FJC105-PRIVATE-CANARY';
    shortage.url += '?jwt=JC105-PRIVATE-CANARY';
    profit.url = profit.url.replace('https:', 'http:');
    const tableSource = evidence.sources.find(item => item.path === evidence.marketObservations[1].dailyTable.path);
    tableSource.url += '&jwt=JC105-PRIVATE-CANARY#review=JC105-PRIVATE-CANARY';
    factors.value.漲.sources.push({ label: '合成代理原件', url: rise.url, validUntil: until });
    factors.value.缺.sources.push({ label: '合成代理原件', url: shortage.url, validUntil: until });
  } });
  const purpose = 'synthetic-test', root = await createTestPublicationRoot({ purpose });
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const batch = day(undefined, '51', [r1[1].originalRepresentativeCode]);
  const result = await publish({ root, purpose, admissionRequest: f.request(batch), expectedCurrent: null, cutoffAt: batch.options.cutoffAt });
  const current = await readCurrent({ root, purpose });
  assert.equal(current.pointer.commitId, result.commitId);
  const { packet, page } = current.artifacts;
  assert.equal(packet.scope, 'rotation-partial');
  assert.deepEqual([packet.coverage.active, packet.coverage.pending], [19, 1]);
  assert.equal(packet.ledgerObservationEligible, false);
  assert.equal(packet.directions[1].researchDisclosure, undefined);
  assert.equal(packet.directions[1].scores, null);
  const [rise, shortage, profit] = packet.directions[0].researchDisclosure.fields;
  assert.equal(rise.originals.length, 1);
  assert.equal(new URL(rise.originals[0]).hash, '');
  for (const item of [shortage, profit]) {
    assert.deepEqual(item.originals, []);
    assert.equal(item.hasUnlinkedOriginals, true);
  }
  assert.doesNotMatch(JSON.stringify(packet), /JC105-PRIVATE-CANARY|jwt=|#review=|http:\/\//);
  assert.doesNotMatch(page.html, /JC105-PRIVATE-CANARY|jwt=|#review=|href="http:\/\//);
  assert.ok(packet.directions[0].researchDisclosure.benchmark.originals.some(url => new URL(url).searchParams.has('date')));
  if (process.env.JC105_FIXTURE_DIR) writeFileSync(join(process.env.JC105_FIXTURE_DIR, 'protected-sources.html'), page.html);
  const { window } = new JSDOM(page.html);
  t.after(() => window.close());
  const row = window.document.querySelector('.direction-card[data-direction-id="1"]');
  assert.equal(row.querySelector('[data-metric="score"]').textContent, '53 分 含代理加分 +15 分');
  assert.match(row.querySelector('details').textContent, /代理值・公司公告調價.*7 分.*代理值・交期延長.*8 分/s);
  assert.match(row.querySelector('details').textContent, /獲利連結.*代理值.*0 分.*已認列收入 2026-10/s);
  assert.equal(row.querySelector('details').textContent.match(/官方原件請向課程團隊查閱/g).length, 2);
  assert.equal(window.document.querySelectorAll('.direction-card').length, 20);
  console.log('TEST/SYNTHETIC partial current readback: 19 active, 1 pending, 20 cards, +15, ledgerObservationEligible=false');
});

test('JC-105 publishes an active incumbent with official PE N/A and shows the observation without a benchmark price', async t => {
  const { f, code, day } = rotationV2Fixture(t, { changeEvidence: ({ evidence, replaceTableBytes }) => {
    const peer = evidence.marketObservations[1];
    replaceTableBytes(peer, peResponse(peer.market, [[peer.code, '-']]));
    reportMissingPe(evidence, peer);
  } });
  const batch = day({ valuationComparable: false, upsidePct: null });
  const candidate = batch.result.selection.value.directions[0].candidates.find(candidate => candidate.code === code);
  assert.equal(candidate.newWinnerEligible, false);
  const purpose = 'synthetic-test', root = await createTestPublicationRoot({ purpose });
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const result = await publish({ root, purpose, admissionRequest: f.request(batch), expectedCurrent: null, cutoffAt: batch.options.cutoffAt });
  const current = await readCurrent({ root, purpose });
  assert.equal(current.pointer.commitId, result.commitId);
  const row = current.artifacts.packet.directions[0];
  assert.equal(row.availability, 'active');
  assert.deepEqual(row.valuation, { method: 'none', quality: null, comparable: false, fairValue: null, upsidePct: null, valuationScore: 0 });
  assert.equal(row.researchDisclosure.benchmark.multiple, null);
  const { window } = new JSDOM(current.artifacts.page.html);
  t.after(() => window.close());
  const detail = window.document.querySelector('.direction-card[data-direction-id="1"] details');
  assert.match(detail.textContent, /估值待驗・缺同窗估值.*觀察日 2026-11-16.*可用同業樣本 0 家/s);
  assert.ok(detail.querySelector('a[href*="afterTrading"]'));
  assert.doesNotMatch(detail.textContent, /基準價 \d|同業本益比 \d/);
  if (process.env.JC105_FIXTURE_DIR) writeFileSync(join(process.env.JC105_FIXTURE_DIR, 'missing-pe.html'), current.artifacts.page.html);
  console.log('TEST/SYNTHETIC PE N/A readback: active incumbent, 0 valuation points, no benchmark price, official day and original retained');
});

test('v2 U4 rejects rounded fractions, wrong source pointers, a downgraded receipt, and changed original bytes', t => {
  const { f, day, bindQualification } = rotationV2Fixture(t);
  const reject = (changes, code) => assert.throws(() => f.admit(day(changes)), { code });
  reject({ upsidePct: '1881/100' }, 'ROTATION_QUALIFICATION');
  reject({ schema: 'imap.rotation-qualification/TEST-v1', upsidePct: '18.81' }, 'ROTATION_QUALIFICATION');
  const researchScoring = structuredClone(bindQualification().researchScoring);
  researchScoring.disclosures[0].sourcePointer = '/rows/4/disclosures/漲/proxy/original';
  reject({ researchScoring }, 'ROTATION_QUALIFICATION');
  const wrongValuation = structuredClone(bindQualification().researchScoring);
  wrongValuation.valuationSources.peerObservationPointer = wrongValuation.valuationSources.targetObservationPointer;
  reject({ researchScoring: wrongValuation }, 'ROTATION_QUALIFICATION');
  const date = day({ upsidePct: '-40/1' }, '150');
  const negative = f.admit(date);
  const assessment = negative.selection.value.directions[0].candidates.find(c => c.researchScoring);
  assert.equal(assessment.newWinnerEligible, false);
  assert.ok(assessment.eligibilityReasons.includes('ROTATION_NEGATIVE_UPSIDE'));
  const evidence = JSON.parse(readFileSync(join(f.root, researchScoring.fieldEvidenceRef.path)));
  const sha = evidence.rows[0].disclosures.漲.proxy.original.sha256;
  writeFileSync(join(f.root, 'intake', 'originals', `${sha}.bin`), 'different original bytes');
  reject({}, 'ROTATION_RESEARCH');
});

test('v2 U4 declines a self-review even with a valid intake receipt', t => {
  const { f, day } = rotationV2Fixture(t, { author: '獨立覆核人' });
  assert.throws(() => f.admit(day()), { code: 'ROTATION_REVIEW' });
});


test('v2 U4 intersects candidate validity from intake and runtime, including pending validity', t => {
  for (const changeIntake of [
    candidate => { candidate.research.invalidatedAt = '2026-11-17T10:00:00Z'; },
    candidate => { candidate.validity.invalidatedAt = '2026-11-17T10:00:00Z'; },
    (candidate, pendingFields) => {
      candidate.validity = null;
      pendingFields.rows.push(slot('pool', '/directions/0/candidates/0/validity'));
    },
  ]) {
    const { f, day } = rotationV2Fixture(t, { changeIntake });
    assert.throws(() => f.admit(day()), /ROTATION_RESEARCH: v2 intake candidate validity/);
  }
});
