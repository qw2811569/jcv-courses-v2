import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { intake } from './expired-evidence-intake.mjs';

const example = new URL('../../docs/specs/imap/2026-11-21-rs52-expired-evidence-test-synthetic.json', import.meta.url);
const schema = new URL('./schema/expired-evidence-disposition-v1.schema.json', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pickKey = ({ directionId, code, field }) => ({ directionId, code, field });

function fixture(t, changeResult = () => {}, changePopulation = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), 'imap-expiry-intake-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const resultFile = join(folder, 'disposition.json');
  const populationFile = join(folder, 'population.json');
  const result = JSON.parse(readFileSync(example));
  const population = {
    source: { asOfDate: '2026-11-20' },
    candidateCount: result.rows.length,
    rows: result.rows.map(row => ({ ...pickKey(row), oldValidUntil: '2026-11-14' }))
  };
  changePopulation(population);
  const populationBytes = JSON.stringify(population) + '\n';
  writeFileSync(populationFile, populationBytes);
  result.populationSha256 = hash(populationBytes);
  changeResult(result);
  writeFileSync(resultFile, JSON.stringify(result, null, 2) + '\n');
  return { resultFile, populationFile, result, population, read: () => intake(resultFile, populationFile) };
}

test('the three-row example matches its exact population bytes and returns PASS', t => {
  const f = fixture(t);
  assert.equal(f.result.populationSha256, JSON.parse(readFileSync(example)).populationSha256);
  assert.deepEqual(f.result, JSON.parse(readFileSync(example)));
  const receipt = f.read();
  assert.equal(receipt.conclusion, 'PASS');
  assert.deepEqual(receipt.counts, { update: 1, withdraw: 1, await_source: 1 });
  assert.equal(receipt.dataClass, 'TEST/SYNTHETIC');
  assert.equal(receipt.populationCount, 3);
  assert.equal(receipt.resultSha256, hash(readFileSync(f.resultFile)));
  assert.equal(receipt.populationSha256, hash(readFileSync(f.populationFile)));
  assert.equal(receipt.schemaSha256, hash(readFileSync(schema)));
});

test('missing, duplicate and extra keys are distinct errors', async t => {
  await t.test('missing', t => {
    const f = fixture(t, result => result.rows.shift());
    const receipt = f.read();
    assert.equal(receipt.conclusion, 'RETURN');
    assert.deepEqual(receipt.missingKeys, [pickKey(f.population.rows[0])]);
    assert.deepEqual(receipt.unmatchedKeys, []);
  });
  await t.test('duplicate in disposition', t => {
    const f = fixture(t, result => result.rows.push(result.rows[0]));
    const receipt = f.read();
    assert.equal(receipt.conclusion, 'RETURN');
    assert.deepEqual(receipt.duplicateKeys.disposition, [pickKey(f.result.rows[0])]);
    assert.deepEqual(receipt.duplicateKeys.population, []);
  });
  await t.test('duplicate in population', t => {
    const f = fixture(t, undefined, population => {
      population.rows.push(population.rows[1]);
      population.candidateCount++;
    });
    const receipt = f.read();
    assert.equal(receipt.conclusion, 'RETURN');
    assert.deepEqual(receipt.duplicateKeys.population, [pickKey(f.population.rows[1])]);
  });
  await t.test('extra', t => {
    const extra = { directionId: 2, code: '0002', field: 'factors.漲', disposition: 'withdraw', sources: [], notes: 'TEST/SYNTHETIC' };
    const receipt = fixture(t, result => result.rows.push(extra)).read();
    assert.equal(receipt.conclusion, 'RETURN');
    assert.deepEqual(receipt.unmatchedKeys, [pickKey(extra)]);
    assert.deepEqual(receipt.missingKeys, []);
  });
});

test('invalid dispositions and invalid updates return schema errors without values', async t => {
  const cases = [
    ['unsupported status', row => { row.disposition = 'PRIVATE_CANARY'; }, '/rows/1/disposition', 'enum'],
    ['missing validUntil on update', row => { delete row.validUntil; }, '/rows/1/validUntil', 'required'],
    ['withdraw carries update data', row => { row.disposition = 'withdraw'; }, '/rows/1', 'not'],
    ['impossible date', row => { row.validUntil = '2026-11-31'; }, '/rows/1/validUntil', 'format'],
    ['missing source date', row => { delete row.sources[0].validUntil; }, '/rows/1/sources/0/validUntil', 'required'],
    ['missing source fingerprint', row => { delete row.sources[0].sha256; }, '/rows/1/sources/0/sha256', 'required'],
    ['impossible retrieval instant', row => { row.sources[0].retrievedAt = '2026-02-30T00:00:00Z'; }, '/rows/1/sources/0/retrievedAt', 'format'],
    ['row expiry exceeds source', row => { row.sources[0].validUntil = '2026-11-30'; }, '/rows/1/sources/0/validUntil', 'earlier_than_update_validity']
  ];
  for (const [name, change, path, rule] of cases) {
    await t.test(name, t => {
      const receipt = fixture(t, result => change(result.rows[1])).read();
      assert.equal(receipt.conclusion, 'RETURN');
      assert.ok(receipt.validationErrors.some(error => error.path === path && error.rule === rule));
      assert.doesNotMatch(JSON.stringify(receipt), /PRIVATE_CANARY/);
    });
  }
});

test('the disposition has to reference the population bytes used for the receipt', t => {
  const receipt = fixture(t, result => { result.populationSha256 = 'b'.repeat(64); }).read();
  assert.equal(receipt.conclusion, 'RETURN');
  assert.ok(receipt.validationErrors.some(error => error.rule === 'population_sha256_mismatch'));
});

test('a parent PE update consumes the matching EPS update; PB and none cannot consume EPS', async t => {
  const pe = { method: 'pe', comparable: true, quality: 'research', multiple: { value: '10', sourceTier: 'TEST/SYNTHETIC' } };
  const pb = { method: 'pb', comparable: true, quality: 'research',
    bvps: { value: '10', periodEnd: '2026-09-30' }, pb: { mode: 'fixed', value: '1.25' } };
  const apply = (result, newValue) => {
    const [parent, child] = result.rows;
    Object.assign(parent, { disposition: 'update', newValue, validUntil: child.validUntil, sources: child.sources });
  };
  const withdrawChild = result => {
    const child = result.rows[1];
    child.disposition = 'withdraw';
    delete child.newValue;
    delete child.validUntil;
  };
  await t.test('paired PE', t => {
    assert.equal(fixture(t, result => apply(result, pe)).read().conclusion, 'PASS');
  });
  await t.test('PE without EPS update', t => {
    const receipt = fixture(t, result => { apply(result, pe); withdrawChild(result); }).read();
    assert.ok(receipt.validationErrors.some(error => error.rule === 'valuation_requires_eps_update'));
  });
  await t.test('disagreeing expiry', t => {
    const receipt = fixture(t, result => { apply(result, pe); result.rows[1].validUntil = '2026-11-29'; }).read();
    assert.ok(receipt.validationErrors.some(error => error.rule === 'valuation_and_eps_must_share_validity'));
  });
  await t.test('PB needs the old EPS withdrawn', t => {
    const receipt = fixture(t, result => apply(result, pb)).read();
    assert.ok(receipt.validationErrors.some(error => error.rule === 'no_eps_method_requires_old_eps_withdrawal'));
  });
  await t.test('PB with the old EPS withdrawn', t => {
    assert.equal(fixture(t, result => { apply(result, pb); withdrawChild(result); }).read().conclusion, 'PASS');
  });
  await t.test('none with old EPS and no withdrawal', t => {
    const none = { method: 'none', comparable: false, quality: null, reason: 'TEST/SYNTHETIC' };
    const receipt = fixture(t, result => apply(result, none)).read();
    assert.ok(receipt.validationErrors.some(error => error.rule === 'no_eps_method_requires_old_eps_withdrawal'));
  });
});

test('withdrawing a parent valuation requires withdrawing its EPS row', async t => {
  for (const disposition of ['update', 'await_source', 'withdraw']) {
    await t.test(disposition, t => {
      const receipt = fixture(t, ({ rows: [parent, child] }) => {
        parent.disposition = 'withdraw';
        child.disposition = disposition;
        if (disposition !== 'update') {
          delete child.newValue;
          delete child.validUntil;
        }
      }).read();
      if (disposition === 'withdraw') {
        assert.equal(receipt.conclusion, 'PASS');
        assert.deepEqual(receipt.validationErrors, []);
      } else {
        assert.equal(receipt.conclusion, 'RETURN');
        assert.deepEqual(receipt.validationErrors, [{
          input: 'disposition', path: '/rows/1/disposition', rule: 'withdrawn_valuation_requires_eps_withdrawal'
        }]);
      }
    });
  }
});

test('unreadable and malformed inputs yield redacted RETURN receipts with available hashes', t => {
  const f = fixture(t);
  const bytes = Buffer.from('{"PRIVATE_CANARY":');
  writeFileSync(f.resultFile, bytes);
  const receipt = intake(f.resultFile, f.populationFile + '.missing');
  assert.equal(receipt.conclusion, 'RETURN');
  assert.equal(receipt.resultSha256, hash(bytes));
  assert.equal(receipt.populationSha256, null);
  assert.deepEqual(receipt.validationErrors.map(error => error.rule), ['invalid_json_or_utf8', 'unreadable']);
  assert.doesNotMatch(JSON.stringify(receipt), /PRIVATE_CANARY|\.missing/);
});

test('reading the same files twice gives byte-identical receipts and leaves the inputs intact', t => {
  const f = fixture(t);
  const run = () => Buffer.from(JSON.stringify(f.read(), null, 2) + '\n');
  const before = [readFileSync(f.resultFile), readFileSync(f.populationFile)];
  const first = run();
  const second = run();
  assert.deepEqual(first, second);
  assert.equal(JSON.parse(first).conclusion, 'PASS');
  assert.deepEqual([readFileSync(f.resultFile), readFileSync(f.populationFile)], before);
});
