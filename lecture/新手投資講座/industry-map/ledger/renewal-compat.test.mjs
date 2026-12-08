import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { makeRule, defaultConfig, ruleSupported } from './rules.mjs';
import { approvedRanking, rankingParameters } from './ranking.mjs';
import { captureAdoption, registerDiagnostics } from './registration.mjs';
import { reconcilePrediction } from './daily.mjs';
import { readRecords } from './store.mjs';
import { hashObject } from './accepted-snapshot.mjs';
import { assemble } from '../pipeline/assemble.mjs';
import { candidateChain, imap } from '../test/adoption-2027-fixtures.mjs';
import { recomputeRenewalF } from './recompute-2027.mjs';

test('renewal extension preserves exact shipping implementation bytes and A/F/G contracts', () => {
  const golden = JSON.parse(readFileSync(new URL('../test/fixtures/2027-adoption/legacy-ledger-contracts.json', import.meta.url)));
  for (const [file, hash] of Object.entries(golden.files)) assert.equal(sha256(readFileSync(new URL(file, import.meta.url))), hash, file);
  for (const family of ['A', 'F', 'G']) assert.equal(makeRule(family, {}).sha256, golden.rules[family], family);
  for (const rubricVersion of ['2026-09-27-legacy929', '2026-10-09-negval']) assert.equal(makeRule('F', { rubricVersion }).sha256, golden.rules.F, rubricVersion);
  const config = defaultConfig(); const approved = approvedRanking(config, '2027-01-04T23:59:59+08:00');
  assert.ok(approved, 'existing owner measurement approval remains valid');
  assert.equal(makeRule('A', rankingParameters).sha256, approved.ruleSha256);
  assert.equal(config.enableA, true);
});

test('CANDIDATE renewal capture keeps A enabled and reconciles new hash-bound F without changing legacy rules', async t => {
  const chain = candidateChain(t); const input = chain.inputs['research-update'];
  const fixtureDir = resolve(chain.root, imap, 'test/fixtures'); await mkdir(fixtureDir, { recursive: true });
  await copyFile(new URL('../test/fixtures/legacy-929-assembled-input.json', import.meta.url), resolve(fixtureDir, 'legacy-929-assembled-input.json'));
  const root = resolve(chain.root, 'CANDIDATE-runtime'); const ledgerRoot = resolve(root, 'ledger');
  const now = '2027-01-04T23:59:59+08:00';
  await captureAdoption({ root, ledgerRoot, input, repositoryRoot: chain.root, now });
  const adoption = (await readRecords(ledgerRoot, 'adoption'))[0].value;
  const assembled = assemble(input);
  const snapshot = { input: { ...input, assembled: assembled.assembled }, assembled: assembled.assembled,
    inputSha256: hashObject(input), assembledSha256: assembled.sha256, rawHashes: ['a'.repeat(64)] };
  await registerDiagnostics({ ledgerRoot, adoption, snapshot, now, asOfDate: input.evaluationDate, config: defaultConfig() });
  const records = await readRecords(ledgerRoot, 'prediction');
  assert.equal(records.filter(r => r.value.family === 'A').length, 20, 'existing A contract registers all new adopted directions');
  const diagnostics = records.filter(r => r.value.family === 'F'); assert.equal(diagnostics.length, 20);
  const legacyF = makeRule('F', { rubricVersion: '2026-10-09-negval' }).sha256;
  for (const { value: p } of diagnostics) {
    assert.notEqual(p.rule.sha256, legacyF, 'new F implementation has its own identity');
    assert.equal(ruleSupported(p), true);
    const result = await reconcilePrediction({ prediction: p, snapshot, original: snapshot,
      asOfDate: input.evaluationDate, now, receipt: { status: 'CANDIDATE_TEST_ONLY' } });
    assert.equal(result.result, 'hit');
    assert.equal(ruleSupported({ ...p, rule: { ...p.rule, sha256: legacyF } }), false, 'new implementation cannot reuse legacy SHA');
  }
  const before = canonicalJson(input); recomputeRenewalF(input); assert.equal(canonicalJson(input), before);
  const wrongQuarter = structuredClone(input); wrongQuarter.rubric.catalystQuarter = '2027Q2';
  assert.throws(() => recomputeRenewalF(wrongQuarter));
  const oldRule = structuredClone(input); oldRule.rubric.version = '2026-10-09-negval';
  assert.throws(() => recomputeRenewalF(oldRule), /unsupported_rule/);
});
