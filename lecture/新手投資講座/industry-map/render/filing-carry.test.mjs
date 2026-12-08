import test from 'node:test';
import assert from 'node:assert/strict';
import { carryRenderFixture } from '../test/filing-carry-render-fixtures.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { validatePacket } from '../lib/packet-validation.mjs';
import { sha256 } from '../lib/core-data.mjs';

test('JC-60 signed candidate has three public filing labels in desktop and mobile, no private policy evidence', async t => {
  const f = await carryRenderFixture(t);
  validateSnapshot('assembled', f.after, 'schema'); validatePacket(f.packet.packet);
  assert.equal(f.packet.packet.directions.filter(row => row.filingStatus).length, 3);
  assert.equal((f.html.match(/class="filing-carry"/g) ?? []).length, 6);
  assert.match(f.html, /class="filing-carry-summary"/);
  assert.match(f.html, /不代表公司尚未公告/);
  assert.doesNotMatch(f.packet.bytes, /policySha256|priorReleaseId|ownerWords|TEST\/CANDIDATE|receiptPath/);
  assert.doesNotMatch(f.defaultHtml, /class="filing-carry"|class="filing-carry-summary"/);
  // Original HEAD renderer, measured before committing the implementation.
  assert.equal(sha256(f.defaultHtml), '255fbc52efb8168e73622c7513e86e164797f29a49f1ce39efda982f2429b249');
});
