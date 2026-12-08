import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preparationCases, preparationEvidence } from '../test/gdata03-preparation-fixtures.mjs';

// Expected STOPs are assertions on real product functions, not confirmed bugs.
// Every case first admits its valid synthetic control. Actual OPS inputs and a
// pre-fix/post-fix regression remain pending; no production code changes here.
const originalFetch = globalThis.fetch;
let uninjectedRequests = 0;
test.before(() => { globalThis.fetch = async () => { uninjectedRequests++; throw new Error('JC-51 forbids uninjected network'); }; });
test.after(() => { globalThis.fetch = originalFetch; assert.equal(uninjectedRequests, 0); });

for (const scenario of preparationCases) {
  test(`JC-51 ${scenario.group} ${scenario.boundary}: synthetic STOP [待正式證據確認]`, async t => {
    assert.deepEqual(preparationEvidence, { source: 'synthetic', productionReceipt: null, confirmedMisblock: false });
    const root = await mkdtemp(join(tmpdir(), 'imap-jc51-preparation-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await scenario.probe(join(root, 'control'), false);
    await assert.rejects(() => scenario.probe(join(root, 'rejected'), true), error => {
      assert.equal(error.name, 'GateError');
      assert.equal(error.code, 'G-DATA-03');
      assert.equal(error.message, 'G-DATA-03: ' + scenario.message);
      return true;
    });
    t.diagnostic('synthetic control admitted; typed STOP reproduced; production cause and misblock remain unconfirmed');
  });
}
