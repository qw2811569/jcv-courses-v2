// U4 reopens JC-103 input bytes before using any v2 qualification claim.
import { basename, dirname, join } from 'node:path';
import { checkResearchIntake } from '../../../../scripts/imap/rotation-research-intake.mjs';
import { parseJson, readRef } from './contracts.mjs';
import { need, same, sameRef } from './state.mjs';

const fields = ['factors', 'valuation', 'catalyst', 'headlineTemplate'];
const disclosureFields = [['漲', 'factors'], ['缺', 'factors'], ['profitLink', 'catalyst']];
const end = date => Date.parse(date.length === 10 ? `${date}T23:59:59.999+08:00` : date);

function readIntake(manifestRef, root) {
  need(basename(manifestRef.path) === 'manifest.json', 'ROTATION_RESEARCH', 'v2 intake manifest.json required');
  const options = { root };
  const manifest = parseJson(readRef(manifestRef, options));
  const directory = dirname(manifestRef.path);
  const receipt = checkResearchIntake(join(root, directory));
  need(receipt.schema === 'imap.rotation-research-intake-receipt/v2'
    && ['PASS', 'PASS_PENDING'].includes(receipt.result)
    && same(receipt.files, { ...manifest.files, 'manifest.json': manifestRef.sha256 }),
  'ROTATION_RESEARCH', 'v2 intake did not pass on the referenced original bytes');
  const ref = file => ({ path: join(directory, file), sha256: receipt.files[file] });
  const pool = parseJson(readRef(ref('candidate-library.json'), options));
  const fieldEvidenceRef = ref('field-evidence.json');
  const evidence = parseJson(readRef(fieldEvidenceRef, options));
  return { receipt, directory, pool, fieldEvidenceRef, evidence };
}

export function verifyIntakeV2Candidate({ root, cache, qualification, candidate, direction, slice, date, cutoffAt }) {
  const manifestRef = qualification.intakeManifestRef;
  const cacheKey = `${manifestRef.path}:${manifestRef.sha256}`;
  if (!cache.has(cacheKey)) cache.set(cacheKey, readIntake(manifestRef, root));
  const { receipt, directory, pool, fieldEvidenceRef, evidence } = cache.get(cacheKey);
  const { directionId } = direction;
  const packaged = pool.directions.find(d => d.directionId === directionId)?.candidates
    .find(c => c.code === candidate.code && c.market === candidate.market);
  const research = candidate.research;
  const cutoff = Date.parse(cutoffAt);
  need(packaged?.researchSliceRef.sha256 === candidate.researchSliceRef.sha256
    && research.locator.commit === receipt.researchCommit
    && Date.parse(receipt.asOf) <= Date.parse(qualification.availableAt)
    && Date.parse(research.reviewAvailableAt) <= Date.parse(qualification.availableAt)
    && sameRef(fieldEvidenceRef, qualification.researchScoring.fieldEvidenceRef),
  'ROTATION_RESEARCH', 'v2 intake candidate, research version, evidence or cutoff differs');

  const validity = packaged.validity;
  need(packaged.research.status === 'complete' && validity?.periodEnd === candidate.validity.periodEnd
    && Date.parse(validity.availableAt) <= cutoff && validity.validFrom <= date && cutoff <= end(validity.validUntil)
    && [packaged.research.invalidatedAt, validity.invalidatedAt].every(at => at === null || cutoff < Date.parse(at)),
  'ROTATION_RESEARCH', 'v2 intake candidate validity is pending, unavailable, expired or invalidated');

  const rows = new Map();
  evidence.rows.forEach((row, index) => {
    if (row.directionId === directionId && row.code === candidate.code) rows.set(row.field, { row, index });
  });
  const reviewHashes = new Set();
  for (const field of fields) {
    const row = rows.get(field)?.row;
    const entry = packaged.research.fieldEvidence.find(e => e.jsonPointer === `/${field}`);
    const bound = research.fieldEvidence.find(e => e.jsonPointer === `/${field}`);
    need(row && same(row.value, slice.direction[field]) && entry?.reviewRef
      && entry.rawRef.sha256 === bound?.rawRef.sha256
      && Date.parse(entry.sourceAvailableAt) === Date.parse(bound.sourceAvailableAt)
      && Date.parse(row.fetchedAt) === Date.parse(bound.fetchedAt)
      && Date.parse(row.validFrom) === Date.parse(bound.validFrom)
      && end(row.validUntil) === end(bound.validUntil)
      && Date.parse(row.validFrom) <= cutoff && cutoff <= end(row.validUntil)
      && (entry.invalidatedAt === null || cutoff < Date.parse(entry.invalidatedAt)),
    'ROTATION_RESEARCH', `v2 ${field} value, source or effective window differs`);
    const reviewHash = entry.reviewRef.sha256;
    need(bound.reviewRef.sha256 === reviewHash, 'ROTATION_REVIEW', `v2 ${field} review binding differs`);
    if (!reviewHashes.has(reviewHash)) {
      const reviewRef = { path: join(directory, 'originals', `${reviewHash}.bin`), sha256: reviewHash };
      const review = parseJson(readRef(reviewRef, { root }));
      need(review.reviewer.trim().toLowerCase() !== slice.author.trim().toLowerCase()
        && Date.parse(review.reviewedAt) >= Date.parse(research.producedAt)
        && Date.parse(review.reviewedAt) <= Date.parse(research.reviewAvailableAt),
      'ROTATION_REVIEW', 'v2 intake requires an independent and timely review of the slice');
      reviewHashes.add(reviewHash);
    }
  }

  need(candidate.reviewRefs.every(review => reviewHashes.has(review.sha256)),
    'ROTATION_REVIEW', 'candidate review refs must match the verified v2 group reviews');
  const summaries = receipt.disclosures[`${directionId}/${candidate.code}`];
  const disclosures = disclosureFields.map(([field, group]) => {
    const { index } = rows.get(group);
    const summary = summaries[field];
    const status = summary.status === 'direct' ? 'direct' : summary.proxy ? 'proxy' : 'no-proxy';
    const suffix = status === 'direct' ? 'originals' : status === 'proxy' ? 'proxy/original' : 'queries';
    return { field, status, points: summary.points, sourcePointer: `/rows/${index}/disclosures/${field}/${suffix}` };
  });
  const { row: valuation, index: valuationIndex } = rows.get('valuation');
  const observationPointer = code => `/marketObservations/${evidence.marketObservations.findIndex(observation =>
    observation.directionId === directionId && observation.code === code)}`;
  const valuationSources = {
    valuePointer: `/rows/${valuationIndex}/value`,
    targetObservationPointer: valuation.comparison ? observationPointer(candidate.code) : null,
    peerObservationPointer: valuation.comparison ? observationPointer(valuation.comparison.peerCode) : null,
  };
  need(same(qualification.researchScoring, { fieldEvidenceRef, disclosures, valuationSources }),
    'ROTATION_QUALIFICATION', 'v2 disclosures and valuation sources must match the independently reviewed intake');
}
