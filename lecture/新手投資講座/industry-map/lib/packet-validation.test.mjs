import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePacket } from './packet-validation.mjs';
import { assemble } from '../pipeline/assemble.mjs';
import { coreFixture } from '../test/core-fixtures.mjs';

const cases = JSON.parse(readFileSync(new URL('../test/fixtures/packet-cases.json', import.meta.url), 'utf8'));
test('packet Schema accepts independent Python oracle', () => {
  for (const entry of cases.cases) validatePacket(entry.expected.packet);
});
test('assembler calls adopted packet projector and validates deterministic output', () => {
  const input = coreFixture(); const one = assemble(input); const two = assemble(input);
  assert.equal(one.packet.bytes, two.packet.bytes); assert.equal(one.packet.sha256, two.packet.sha256);
  assert.equal(one.packet.packet.directions.length, 20);
  assert.ok(!one.packet.bytes.includes('internalRef')); assert.ok(!one.packet.bytes.includes('docs/self-media/'));
});
test('packet Schema fails closed on malformed exact, leaked extra field, invalid seat, missing threshold', () => {
  const packet = cases.cases[0].expected.packet;
  for (const change of [
    value => { value.directions[0].valuation.fairValue.exact = 'NaN'; },
    value => { value.directions[0].privateNote = 'private'; },
    value => { value.directions[0].seat = 'buy'; },
    value => { delete value.directions[0].valuation.thresholds; },
    value => { value.coverage.repriced = 999; },
  ]) { const broken = structuredClone(packet); change(broken); assert.throws(() => validatePacket(broken), /G-ENG-01/); }
});
