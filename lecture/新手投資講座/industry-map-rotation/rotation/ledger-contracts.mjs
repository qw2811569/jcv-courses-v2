// U7 is a separate, private TEST ledger. Legacy prediction bytes are never extended.
import { canonicalJson, canonicalSha256, sha256, parseJson } from './contracts.mjs';
import { need, same, sameRef } from './state.mjs';
import { validatePublication } from './publication-contracts.mjs';
import { validateEvent, assertNonSecret } from '../../industry-map/ledger/intake-contracts.mjs';
import { checkFile, checkChains } from '../../industry-map/ledger/intake-files.mjs';
import { calculateDirections } from '../../industry-map/pipeline/assemble.mjs';
import { hashObject as legacyHash } from '../../industry-map/ledger/accepted-snapshot.mjs';
export { canonicalJson, canonicalSha256, sha256, parseJson };
export const ledgerKinds = ['rotation-snapshot', 'rotation-link'];
export const ledgerHeader = kind => ({ schema: `imap.${kind}/v1`, version: 1, provenance: 'TEST/SYNTHETIC' });
const isSha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
function keys(value, expected) {
  need(same(Object.keys(value).sort(), expected.sort()), 'ROTATION_LEDGER_SCHEMA', 'unknown or missing fields');
}

export function eligiblePublication(current) {
  need(current?.artifacts && current.pointer && current.record && current.manifest,
    'ROTATION_LEDGER_ADOPTION', 'selection alone is not adoption');
  const { artifacts: a, manifest: m, pointer: p, record: r } = current;
  validatePublication('assembled', a.assembled); validatePublication('release', m);
  const v = a.assembled, adoption = a['adoption-intent'], receipt = a['adoption-receipt'];
  need(v.scope === 'rotation-full' && m.scope === 'rotation-full' && v.coverage.active === 20
    && v.coverage.carried === 0 && v.coverage.pending === 0
    && v.directions.every(d => d.availability === 'active' && d.carry === null)
    && v.sources.carryDecisionRef === null && v.sources.carryManifestRef === null
    && a.selection.directions.every(d => d.availability === 'active' && d.pin.status !== 'invalid')
    && a['calculation-filings'].stocks.every(s => !s.carryForward),
  'ROTATION_LEDGER_INCOMPLETE', 'partial, carry and pin-invalid are refused as a whole');
  need(isSha(p.commitId) && p.commitId === m.commitId && r.commitId === p.commitId
    && sha256(canonicalJson(r)) === p.recordRef.sha256 && canonicalSha256(m) === p.manifestRef.sha256
    && sameRef(r.manifestRef, p.manifestRef) && receipt?.commitId === p.commitId
    && receipt.state === 'effective-if-current' && sameRef(receipt.adoptionRef, v.adoptionRef)
    && sameRef(receipt.selectionRef, v.selectionRef)
    && canonicalSha256(adoption) === v.adoptionRef.sha256
    && canonicalSha256(a.selection) === v.selectionRef.sha256
    && canonicalSha256(a.judgment) === v.judgmentRef.sha256
    && canonicalSha256(a.rubric) === v.rubricRef.sha256
    && sameRef(adoption.selectionRef, v.selectionRef) && sameRef(adoption.judgmentRef, v.judgmentRef),
  'ROTATION_LEDGER_ADOPTION', 'effective commit, adoption and selection must agree');
  for (const [kind, ref] of Object.entries(m.artifacts)) {
    need(Object.hasOwn(a, kind) && canonicalSha256({ schema: 'imap.rotation-publication-artifact/TEST-v1',
      provenance: 'TEST/SYNTHETIC', commitId: p.commitId, kind, value: a[kind] }) === ref.sha256,
    'ROTATION_LEDGER_ADOPTION', 'publication artifact drift');
  }
  return current;
}

export function validateLedgerEvent(kind, value) {
  assertNonSecret(value);
  need(ledgerKinds.includes(kind) && value?.schema === ledgerHeader(kind).schema && value.version === 1
    && value.provenance === 'TEST/SYNTHETIC', 'ROTATION_LEDGER_SCHEMA', 'unknown ledger contract');
  if (kind === 'rotation-link') {
    keys(value, ['schema', 'version', 'provenance', 'predictionId', 'predictionSha256', 'snapshotSha256',
      'commitId', 'policySha256', 'poolSha256', 'selectionSha256', 'adoptionSha256', 'directionId', 'mode']);
    need(['predictionId', 'predictionSha256', 'snapshotSha256', 'commitId', 'policySha256', 'poolSha256',
      'selectionSha256', 'adoptionSha256'].every(k => isSha(value[k]))
      && Number.isInteger(value.directionId) && value.directionId >= 1 && value.directionId <= 20
      && ['pin', 'automatic', 'owner-override'].includes(value.mode), 'ROTATION_LEDGER_SCHEMA', 'invalid link');
  } else {
    keys(value, ['schema', 'version', 'provenance', 'commitId', 'policySha256', 'poolSha256', 'snapshot', 'publication', 'rawFiles']);
    const c = eligiblePublication(value.publication), s = value.snapshot;
    need(value.commitId === c.pointer.commitId && value.policySha256 === c.artifacts.assembled.rotationPolicyRef.sha256
      && value.poolSha256 === c.artifacts.assembled.poolRef.sha256, 'ROTATION_LEDGER_SCHEMA', 'snapshot identity differs');
    validateEvent('snapshot', s);
    need(s.inputSha256 === sha256(canonicalJson(s.input)) && s.assembledSha256 === canonicalSha256(s.assembled)
      && s.input.judgmentBytes === canonicalJson(c.artifacts.judgment)
      && s.input.rubricBytes === canonicalJson(c.artifacts.rubric)
      && same(s.input.judgment, c.artifacts.judgment) && same(s.input.rubric, c.artifacts.rubric)
      && s.input.evaluationDate === c.manifest.evaluationDate && s.input.market.tradeDate === s.input.evaluationDate
      && s.input.filings.observedOn === s.input.evaluationDate && s.input.market.source.status === 'complete'
      && s.input.filings.stocks.every(r => !r.carryForward)
      && s.manifestSha256 === canonicalSha256(c.manifest) && s.receiptSha256 === canonicalSha256(s.receipt)
      && s.receipt.commitId === value.commitId && s.input.releaseId === value.commitId
      && same(s.assembled.directions, calculateDirections({ ...s.input, evaluationDate: s.input.evaluationDate }))
      && c.artifacts['calculation-market'].stocks.every(row => {
        const stock = s.input.market.stocks.find(r => r.code === row.code);
        return stock?.market === row.market && stock.close === row.close;
      }), 'ROTATION_LEDGER_SCHEMA', 'snapshot source drift');
    need(Array.isArray(value.rawFiles) && value.rawFiles.length > 0
      && new Set(value.rawFiles.map(r => r.sha256)).size === value.rawFiles.length,
    'ROTATION_LEDGER_RAW', 'complete unique raw set required');
    for (const row of value.rawFiles) {
      keys(row, ['sha256', 'base64']);
      need(isSha(row.sha256) && typeof row.base64 === 'string' && sha256(Buffer.from(row.base64, 'base64')) === row.sha256,
        'ROTATION_LEDGER_RAW', 'raw bytes drift');
      assertNonSecret(Buffer.from(row.base64, 'base64').toString('utf8'));
    }
    const hashes = [...new Set([...Object.values(s.input.market.source.rawSha256), ...s.input.filings.sources.map(r => r.rawSha256)])].sort();
    need(same(s.rawHashes, hashes) && same(hashes, value.rawFiles.map(r => r.sha256).sort()),
      'ROTATION_LEDGER_RAW', 'observation raw missing');
  }
  return value;
}

export function checkLedgerFile(path, raw, expected) {
  if (path.startsWith('legacy/')) return { ...checkFile(path.slice(7), raw, expected), path };
  const match = /^(rotation-snapshot|rotation-link)\/([a-f0-9]{64})\.json$/.exec(path);
  need(match && sha256(raw) === match[2] && (!expected || expected.sha256 === match[2] && expected.bytes === raw.length),
    'ROTATION_LEDGER_SCHEMA', 'unknown kind, filename, hash or size');
  assertNonSecret(raw.toString('utf8'));
  const value = parseJson(raw); validateLedgerEvent(match[1], value);
  return { path, sha256: match[2], bytes: raw.length, kind: match[1], value };
}
export function checkLedgerChains(rows) {
  checkChains(rows.filter(r => r.path.startsWith('legacy/')).map(r => ({ ...r, path: r.path.slice(7) })));
  const predictions = rows.filter(r => r.kind === 'prediction'), snapshots = rows.filter(r => r.kind === 'rotation-snapshot');
  for (const row of snapshots) need(rows.some(s => s.kind === 'snapshot' && s.sha256 === legacyHash(row.value.snapshot)),
    'ROTATION_LEDGER_LINK', 'legacy snapshot bytes missing');
  for (const row of rows.filter(r => r.kind === 'rotation-link')) {
    const v = row.value, p = predictions.find(p => p.value.id === v.predictionId && p.sha256 === v.predictionSha256);
    const s = snapshots.find(s => s.sha256 === v.snapshotSha256)?.value;
    const selection = s?.publication.artifacts.selection.directions.find(d => d.directionId === v.directionId);
    const transition = s?.publication.artifacts.transitions.find(d => d.directionId === v.directionId);
    need(p && s && p.value.subject.directionId === v.directionId && s.commitId === v.commitId
      && s.policySha256 === v.policySha256 && s.poolSha256 === v.poolSha256
      && s.publication.artifacts.assembled.selectionRef.sha256 === v.selectionSha256
      && s.publication.artifacts.assembled.adoptionRef.sha256 === v.adoptionSha256
      && p.value.subject.code === s.snapshot.input.judgment.directions.find(d => d.id === v.directionId)?.representative.code
      && v.mode === (selection.pin.status === 'active' ? 'pin' : transition.route)
      && Date.parse(p.value.registeredAt) <= Date.parse(s.snapshot.observedAt),
    'ROTATION_LEDGER_LINK', 'orphan or mixed-version link');
  }
}
