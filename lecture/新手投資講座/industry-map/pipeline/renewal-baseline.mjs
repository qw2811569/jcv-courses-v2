import { readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { canonicalJson, sha256, requireGate, GateError } from '../lib/core-data.mjs';
import { projectPacket } from '../lib/packet-projector.mjs';
import { RENEWAL_VERSION } from '../lib/rubric-contract.mjs';

function readInside(root, path) {
  const base = realpathSync(root); const file = realpathSync(resolve(base, path)); const rel = relative(base, file);
  requireGate(!rel.startsWith('..') && !isAbsolute(rel), 'G-DIFF-01', 'baseline reference outside root');
  return readFileSync(file, 'utf8');
}

/** Authenticate the daily exception against the real preceding publication. */
function publishedBaseline(baseline, evidenceRoot) {
  requireGate(evidenceRoot && /^[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(baseline.releaseId), 'G-DIFF-01', 'daily baseline needs published provenance');
  const pointer = readlinkSync(resolve(evidenceRoot, 'site/current'));
  requireGate(pointer === 'releases/' + baseline.releaseId, 'G-DIFF-01', 'baseline is not current publication');
  const inputs = readInside(evidenceRoot, 'calculations/' + baseline.releaseId + '/inputs.json');
  requireGate(inputs === canonicalJson(baseline), 'G-DIFF-01', 'published baseline inputs differ');
  const packet = readInside(evidenceRoot, 'site/' + pointer + '/packet.json');
  requireGate(packet === projectPacket(baseline.assembled, { releaseId: baseline.releaseId }).bytes, 'G-DIFF-01', 'published baseline projection differs');
}

/** Preserve the active old baseline while applying an explicitly signed two-step rebase. */
export function selectRenewalBaseline({ baseline, judgmentBytes, rubric, approval, root, evidenceRoot }) {
  if (rubric.version !== RENEWAL_VERSION) return baseline;
  try {
    requireGate(baseline, 'G-DIFF-01', 'renewal requires its exact migration baseline');
    const expected = approval.approval.renewal.baseline;
    const hash = sha256(canonicalJson(baseline));
    if (hash === expected.sha256) return baseline;
    if (baseline.assembled?.judgment?.sha256 === sha256(judgmentBytes)
      && sha256(baseline.rubricBytes) === approval.approval.rubricSha256) {
      publishedBaseline(baseline, evidenceRoot); return baseline;
    }
    const predecessor = approval.renewalPredecessor;
    requireGate(approval.approval.renewal.stage === 'research-update' && predecessor?.stage === 'rule-migration'
      && hash === predecessor.baseline.sha256, 'G-DIFF-01', 'active baseline not covered by signed migration');
    const bytes = readInside(root, expected.path);
    requireGate(sha256(bytes) === expected.sha256, 'G-DIFF-01', 'signed rebase hash mismatch');
    return JSON.parse(bytes);
  } catch (error) {
    if (error instanceof GateError && error.code === 'G-DIFF-01') throw error;
    throw new GateError('G-DIFF-01', 'published/signed migration baseline unavailable');
  }
}
