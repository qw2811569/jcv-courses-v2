// Standalone, read-only receipt. No runtime admission, selection or writer imports.
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse as parseHtml } from 'parse5';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
import { isTradeDate, validateCalendar } from '../../lecture/新手投資講座/industry-map/pipeline/calendar.mjs';
import { canonicalJson, parseJson, sha256, validateContract } from '../../lecture/新手投資講座/industry-map-rotation/rotation/contracts.mjs';
import { decimalExact, parseExact, compareExact } from '../../lecture/新手投資講座/industry-map-rotation/rotation/exact.mjs';
import { holdingSessions, memoryReceipt } from '../../lecture/新手投資講座/industry-map-rotation/rotation/state.mjs';

const CONTRACT_COMMIT = 'bc52a60090878faab23e60632e8a429f38e628d4';
const PROVENANCE = 'RESEARCH_CANDIDATE';
const FILES = {
  manifest: 'manifest.json', policy: 'rotation-policy.json', pool: 'candidate-library.json',
  seed: 'rotation-seed.json', baseline: 'rotation-baseline.json', state: 'rotation-state.json',
  fieldEvidence: 'field-evidence.json', missingEvidence: 'missing-evidence.json', pendingFields: 'pending-fields.json',
};
const SCHEMAS = {
  manifest: 'imap.rotation-research-intake/v1',
  policy: 'imap.rotation-policy/v1', pool: 'imap.rotation-pool/v1', state: 'imap.rotation-state/v1',
  seed: 'imap.rotation-seed-proposal/v1', baseline: 'imap.rotation-baseline-proposal/v1',
  fieldEvidence: 'imap.rotation-field-evidence/v1', missingEvidence: 'imap.rotation-missing-evidence/v1',
  pendingFields: 'imap.rotation-pending-fields/v1',
  fieldValues: 'imap.judgment/v2',
};
const FIELD_REFS = {
  factors: 'factorsRef', valuation: 'valuationInputsRef', catalyst: 'catalystRef', headlineTemplate: 'headlineTemplateRef',
};
const CORE = new Set(['policy', 'pool', 'state']);
const MISSING_REASONS = ['missing-source', 'missing-value', 'missing-review', 'missing-validity', 'other'];

const readSchema = path => parseJson(readFileSync(new URL(path, import.meta.url)));
const intakeSchema = readSchema('./rotation-research-intake-v1.schema.json');
const intakeV2Schema = readSchema('./rotation-research-intake-v2.schema.json');
const { directions: r1Directions, ...r1Source } = readSchema('./rotation-research-intake-r1.json');
const R1_STOCKS = new Map(r1Directions.flatMap(d => d.stocks.map(c => [`${d.directionId}/${c.code}`, c.market])));
const R1_ORIGINAL = new Map(r1Directions.map(d => [d.directionId, d.originalRepresentativeCode]));
const R1_DIRECTIONS = new Map(r1Directions.map(d => [d.directionId, d.stocks]));
const FINANCIAL_DIRECTION = 16;
const V2_SCHEMAS = { ...SCHEMAS, manifest: 'imap.rotation-research-intake/v2', fieldEvidence: 'imap.rotation-field-evidence/v2' };
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const CALENDAR_PATH = /^(?:lecture\/新手投資講座\/industry-map\/research\/calendar\/|docs\/specs\/imap\/proposals\/2027-calendar\/)\d{4}\.json$/;
// The existing judgment schema uses conditional keywords without repeating their types.
const ajv = new Ajv2020({ strict: true, strictTypes: false, strictRequired: false, allErrors: true, ownProperties: true });
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const validTimestamp = s => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s)
  && validDate(s.slice(0, 10)) && Number.isFinite(Date.parse(s));
const validSourceUrl = s => {
  if (!/^https?:\/\/[^/\s\\]+(?:[/?#][^\s\\]*)?$/i.test(s)) return false;
  try {
    const url = new URL(s);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
};
ajv.addFormat('date', validDate);
ajv.addFormat('date-time', validTimestamp);
ajv.addFormat('source-url', validSourceUrl);
ajv.addSchema(readSchema('../../lecture/新手投資講座/industry-map/schema/judgment-v2.schema.json'), 'https://schemas.jcv.invalid/imap/judgment/v2');
ajv.addSchema(intakeSchema);
ajv.addSchema(intakeV2Schema);

// Overlay only the allowed slots on fresh, in-memory copies of the existing schemas.
// The checked-in schemas and their runtime consumers keep their strict v1 types.
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] });
const policySchema = readSchema('../../lecture/新手投資講座/industry-map-rotation/schema/rotation-policy-v1.schema.json');
ajv.addSchema(policySchema);
const draftPool = readSchema('../../lecture/新手投資講座/industry-map-rotation/schema/rotation-pool-v1.schema.json');
draftPool.$id = 'https://schemas.jcv.invalid/imap/rotation-research-intake/pool-draft/v1';
const candidateProps = draftPool.properties.directions.items.properties.candidates.items.properties;
candidateProps.validity = nullable(candidateProps.validity);
candidateProps.reviewRefs.items = nullable(candidateProps.reviewRefs.items);
candidateProps.reviewRefs = nullable(candidateProps.reviewRefs);
const research = structuredClone(policySchema.$defs.research);
const fieldEvidence = structuredClone(policySchema.$defs.fieldEvidence);
fieldEvidence.properties.reviewRef = nullable(fieldEvidence.properties.reviewRef);
research.properties.fieldEvidence.items = fieldEvidence;
candidateProps.research = research;
const draftState = readSchema('../../lecture/新手投資講座/industry-map-rotation/schema/rotation-state-v1.schema.json');
draftState.$id = 'https://schemas.jcv.invalid/imap/rotation-research-intake/state-draft/v1';
const stateProps = draftState.properties.directions.items.properties;
stateProps.selectedAt = nullable(stateProps.selectedAt);
stateProps.lastEvaluatedDate = nullable(stateProps.lastEvaluatedDate);
stateProps.eligibleHoldingSessions = nullable(stateProps.eligibleHoldingSessions);
const draftPolicy = structuredClone(policySchema);
draftPolicy.$id = 'https://schemas.jcv.invalid/imap/rotation-research-intake/policy-draft/v1';
draftPolicy.properties.validFrom = nullable(draftPolicy.properties.validFrom);
draftPolicy.properties.validUntil = nullable(draftPolicy.properties.validUntil);
const DRAFT_VALIDATE = { policy: ajv.compile(draftPolicy), pool: ajv.compile(draftPool), state: ajv.compile(draftState) };
const INTAKE_VALIDATE = Object.fromEntries(Object.keys(FILES).filter(kind => !CORE.has(kind))
  .map(kind => [kind, ajv.getSchema(`${intakeSchema.$id}#/$defs/${kind}`)]));
const INTAKE_V2_VALIDATE = Object.fromEntries(['manifest', 'fieldEvidence']
  .map(kind => [kind, ajv.getSchema(`${intakeV2Schema.$id}#/$defs/${kind}`)]));
const validateV2Review = ajv.getSchema(`${intakeV2Schema.$id}#/$defs/reviewReceipt`);

const marker = /(?:^|[^a-z\d])(?:test|synthetic)(?=$|[^a-z\d])/i;
function hasSyntheticMarker(value) {
  if (typeof value === 'string') {
    const normalized = value.normalize('NFKC');
    const decoded = normalized.replace(/%([\da-f]{2})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
    return marker.test(normalized) || marker.test(decoded);
  }
  return value !== null && typeof value === 'object'
    && Object.entries(value).some(([key, child]) => hasSyntheticMarker(key) || hasSyntheticMarker(child));
}

function readRegular(path) {
  // Inspect the opened file, never follow a symlink or block on a named pipe.
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!fstatSync(fd).isFile()) return null;
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

function readFixedCalendar({ path, sha256: expectedSha }) {
  if (!CALENDAR_PATH.test(path)) throw new Error('calendar path');
  const bytes = readRegular(join(repoRoot, path));
  if (!bytes || sha256(bytes) !== expectedSha) throw new Error('calendar SHA256');
  return validateCalendar(parseJson(bytes));
}

const sameRef = (a, b) => a != null && b != null && a.path === b.path && a.sha256 === b.sha256;
const pending = ruling => ruling.status === 'pending' && ruling.ref === null;
const endOfValidity = s => Date.parse(validDate(s) ? `${s}T23:59:59.999+08:00` : s);
const fieldKey = ({ directionId, code, field }) => `${directionId}/${code}/${field}`;

const INDEX = '(?:0|[1-9][0-9]*)';
const CANDIDATE = `/directions/${INDEX}/candidates/${INDEX}`;
const SLOT = {
  policy: /^\/(?:validFrom|validUntil)$/,
  pool: new RegExp(`^(?:/directions/${INDEX}/seed/effectiveFrom|${CANDIDATE}/(?:validity|reviewRefs(?:/${INDEX})?|research/(?:fieldEvidence/${INDEX}/reviewRef|reviewAvailableAt|availableAt)))$`),
  baseline: /^\/date$/,
  state: new RegExp(`^/directions/${INDEX}/(?:selectedAt|lastEvaluatedDate|eligibleHoldingSessions)$`),
  seed: new RegExp(`^/directions/${INDEX}/effectiveFrom$`),
};
const reviewPending = c => c.reviewRefs === null || c.reviewRefs.some(ref => ref === null)
  || c.research.fieldEvidence.some(e => e.reviewRef === null);
const differingDates = (a, b) => a !== null && b !== null && a !== b;

function pendingSlots(kind, doc) {
  const slots = [];
  const visit = (v, pointer) => {
    if (v === null && SLOT[kind].test(pointer)) slots.push(pointer);
    if (v !== null && typeof v === 'object') {
      for (const [key, child] of Object.entries(v)) {
        visit(child, `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`);
      }
    }
  };
  visit(doc, '');
  return slots;
}

function checkPending(valid, issue) {
  const slots = new Map(Object.keys(SLOT).map(kind => [
    FILES[kind], new Set(pendingSlots(kind, valid[kind])),
  ]));
  const seen = new Set();
  const rows = valid.pendingFields?.rows ?? [];
  for (const { file, jsonPointer } of rows) {
    const key = `${file}:${jsonPointer}`;
    if (seen.has(key)) issue('PENDING_FIELD_DUPLICATED', FILES.pendingFields, key);
    else if (!slots.get(file).delete(jsonPointer)) issue('PENDING_FIELD_NOT_NULL_OR_NOT_ALLOWED', FILES.pendingFields, key);
    seen.add(key);
  }
  for (const [file, pointers] of slots) {
    for (const pointer of pointers) issue('NULL_FIELD_NOT_DECLARED', file, pointer);
  }
  return rows;
}

// Recheck the v1 pool invariants that do not depend on a missing review or validity.
// All non-null values have already passed the original schema constraints.
function validateDraftPool(pool, issue) {
  for (const d of pool.directions) {
    if (d.initialSeed !== d.seed.code || !d.candidates.some(c => c.code === d.seed.code && c.market === d.seed.market)) {
      issue('SEED_IDENTITY_MISMATCH', FILES.pool, String(d.directionId));
    }
    for (const c of d.candidates) {
      const at = `${d.directionId}/${c.code}`;
      if (c.validity && (c.validity.validFrom > c.validity.validUntil
        || (c.validity.announcedAt !== null && Date.parse(c.validity.announcedAt) > Date.parse(c.validity.availableAt)))) {
        issue('ROTATION_VALIDITY', FILES.pool, at);
      }
      if ((c.exposureStatus === 'declared' && c.exposureRefs.length === 0)
        || (c.peerDependencies.status === 'none' && c.peerDependencies.peers.length > 0)
        || (c.peerDependencies.status === 'complete' && c.peerDependencies.peers.length === 0)) {
        issue('SCHEMA_INVALID', FILES.pool, at);
      }
      const reviewMissing = reviewPending(c);
      const r = c.research;
      const hasReviewRef = (c.reviewRefs ?? []).some(ref => ref !== null) || r.fieldEvidence.some(e => e.reviewRef !== null);
      if (!hasReviewRef && (r.reviewAvailableAt !== null || r.availableAt !== null)) {
        issue('REVIEW_TIMESTAMPS_WITHOUT_REFS', FILES.pool, at);
      }
      if ((r.status === 'pending' && r.missingFields.length === 0)
        || (r.status === 'complete' && (reviewMissing || r.reviewAvailableAt === null || r.availableAt === null))
        || (r.reviewAvailableAt === null && r.availableAt !== null)) {
        issue('ROTATION_PENDING', FILES.pool, at);
      }
      if (r.status === 'complete' && (r.missingFields.length > 0
        || ['locator', 'factorsRef', 'valuationInputsRef', 'catalystRef', 'headlineTemplateRef', 'producedAt', 'researchVersionSha']
          .some(key => r[key] === null)
        || r.fieldEvidence.length === 0)) {
        issue('ROTATION_PENDING', FILES.pool, at);
      }
      const pointers = new Set();
      const times = [r.producedAt, r.reviewAvailableAt].filter(v => v !== null).map(Date.parse);
      for (const e of r.fieldEvidence) {
        if (e.directionId !== d.directionId || e.candidateCode !== c.code || pointers.has(e.jsonPointer)) {
          issue('ROTATION_IDENTITY', FILES.pool, at);
        }
        pointers.add(e.jsonPointer);
        const sourceAt = validTimestamp(e.publishedAt ?? '') ? e.publishedAt : e.firstObservedAt;
        if (sourceAt === null || e.sourceAvailableAt === null || e.validFrom === null || e.validUntil === null
          || Date.parse(sourceAt) !== Date.parse(e.sourceAvailableAt)) issue('ROTATION_VALIDITY', FILES.pool, at);
        times.push(Date.parse(e.sourceAvailableAt));
      }
      if (r.availableAt !== null && Date.parse(r.availableAt) !== Math.max(...times)) issue('ROTATION_VALIDITY', FILES.pool, at);
    }
  }
}

function validateProposal({ policy, pool, seed, baseline, state }, hashes, issue) {
  const ref = kind => ({ path: FILES[kind], sha256: hashes[FILES[kind]] });
  if (policy) {
    if (policy.status !== 'pending' || policy.ownerRuling !== null || policy.approvedAt !== null
        || !Object.values(policy.authorizations).every(pending)
        || Object.values(policy.questions).some(q => q.status === 'resolved')
        || policy.parameters.precision.status === 'resolved' || policy.parameters.shadow.status === 'resolved') {
      issue('AUTHORITY_NOT_PENDING', FILES.policy);
    }
    if (!sameRef(policy.poolRef, ref('pool'))) issue('REF_MISMATCH', FILES.policy, '/poolRef');
    if (!sameRef(policy.baselineRef, ref('baseline'))) issue('REF_MISMATCH', FILES.policy, '/baselineRef');
    if (policy.validFrom !== null && policy.validUntil !== null && policy.validFrom > policy.validUntil) {
      issue('ROTATION_VALIDITY', FILES.policy, '/validUntil');
    }
    if (baseline?.date != null && ((policy.validFrom !== null && baseline.date < policy.validFrom)
      || (policy.validUntil !== null && baseline.date > policy.validUntil))) {
      issue('BASELINE_DATE_OUTSIDE_POLICY', FILES.baseline, '/date');
    }
  }

  if (state) {
    if (state.policySha !== ref('policy').sha256) issue('REF_MISMATCH', FILES.state, '/policySha');
    if (state.poolSha !== ref('pool').sha256) issue('REF_MISMATCH', FILES.state, '/poolSha');
    if (!sameRef(state.seedRef, ref('seed'))) issue('REF_MISMATCH', FILES.state, '/seedRef');
    if (state.priorStateRef !== null || state.priorStateSha !== null || state.selectionRef !== null) {
      issue('NOT_INITIAL_STATE', FILES.state);
    }
    if (baseline && !sameRef(state.calendarRef, baseline.calendarRef)) issue('REF_MISMATCH', FILES.state, '/calendarRef');
    validateHoldingSessions(state, issue);
    for (const row of state.directions) {
      if (row.route !== 'none' || row.challenger !== null || row.streak !== 0 || row.pinRef !== null
          || row.streakKey !== null || row.streakKeySha !== null
          || row.pendingDecision !== null || row.pendingDecisionRef !== null) {
        issue('NOT_INITIAL_STATE', FILES.state, String(row.directionId));
      }
      if (row.selectedAt !== null && row.lastEvaluatedDate !== null && row.selectedAt > row.lastEvaluatedDate) {
        issue('ROTATION_VALIDITY', FILES.state, String(row.directionId));
      }
    }
  }

  const seedRows = byDirection(seed, FILES.seed, issue);
  const baselineRows = byDirection(baseline, FILES.baseline, issue);
  const stateRows = byDirection(state, FILES.state, issue);
  if (!pool) return;
  if (!pending(pool.ownerPoolRuling)) issue('AUTHORITY_NOT_PENDING', FILES.pool, '/ownerPoolRuling');
  for (const d of pool.directions) {
    const id = String(d.directionId);
    const original = R1_ORIGINAL.get(d.directionId);
    if (d.initialSeed !== original || d.seed.code !== original) {
      issue('R1_INITIAL_REPRESENTATIVE_MISMATCH', FILES.pool, id, original);
    }
    if (d.competition === 'enabled' || d.seed.status !== 'pending' || d.seed.ownerRef !== null) {
      issue('AUTHORITY_NOT_PENDING', FILES.pool, id);
    }
    if (!sameRef(d.seedRef, ref('seed')) || !sameRef(d.seed.baselineRef, ref('baseline'))) {
      issue('REF_MISMATCH', FILES.pool, id);
    }
    for (const c of d.candidates) {
      if (!pending(c.ownerPoolRuling) || c.research.approvedAt !== null || c.research.effectiveFrom !== null) {
        issue('AUTHORITY_NOT_PENDING', FILES.pool, `${id}/${c.code}`);
      }
    }
    const seedRow = seedRows.get(d.directionId);
    if (seed && (!seedRow || seedRow.code !== d.seed.code || seedRow.market !== d.seed.market
      || differingDates(seedRow.effectiveFrom, d.seed.effectiveFrom))) issue('SEED_IDENTITY_MISMATCH', FILES.seed, id);
    const baselineRow = baselineRows.get(d.directionId);
    if (baseline && (!baselineRow || baselineRow.code !== d.seed.code || baselineRow.market !== d.seed.market
      || (baseline.date !== null && [d.seed.effectiveFrom, seedRow?.effectiveFrom].some(date => date != null && date > baseline.date)))) {
      issue('BASELINE_IDENTITY_MISMATCH', FILES.baseline, id);
    }
    const stateRow = stateRows.get(d.directionId);
    if (state && (!stateRow || stateRow.incumbent !== d.seed.code
      || differingDates(stateRow.selectedAt, d.seed.effectiveFrom)
      || (seedRow && differingDates(stateRow.selectedAt, seedRow.effectiveFrom))
      || (baseline && differingDates(stateRow.lastEvaluatedDate, baseline.date))
      || (baseline?.date != null && stateRow.selectedAt !== null && stateRow.selectedAt > baseline.date))) {
      issue('STATE_IDENTITY_MISMATCH', FILES.state, id);
    }
  }
}

function validateHoldingSessions(state, issue) {
  const withDates = state.directions.filter(row => row.selectedAt !== null && row.lastEvaluatedDate !== null);
  for (const [i, row] of state.directions.entries()) {
    if ((row.selectedAt === null || row.lastEvaluatedDate === null) && row.eligibleHoldingSessions !== null) {
      issue('HOLDING_SESSIONS_NOT_PENDING', FILES.state, `/directions/${i}/eligibleHoldingSessions`);
    }
  }
  if (withDates.length === 0) return;
  let calendar;
  try {
    calendar = readFixedCalendar(state.calendarRef);
  } catch {
    issue('HOLDING_CALENDAR_UNVERIFIED', FILES.state, '/calendarRef');
    return;
  }
  const receipt = memoryReceipt(calendar, 'calendar');
  for (const row of withDates) {
    try {
      if (isTradeDate(row.lastEvaluatedDate, calendar)
        && row.eligibleHoldingSessions === holdingSessions(receipt, row.selectedAt, row.lastEvaluatedDate)) continue;
    } catch { /* Dates must be valid sessions in the exact calendar. */ }
    issue('HOLDING_SESSIONS_MISMATCH', FILES.state, String(row.directionId));
  }
}

function byDirection(doc, file, issue) {
  const byId = new Map();
  for (const row of doc?.directions ?? []) {
    if (byId.has(row.directionId)) issue('DUPLICATE_DIRECTION', file, String(row.directionId));
    byId.set(row.directionId, row);
  }
  return byId;
}

/** Check only refs to fixed package files. Off-package original locators are metadata. */
function checkPackageRefs(doc, hashes, mismatch) {
  if (doc === null || typeof doc !== 'object') return;
  if (typeof doc.path === 'string' && typeof doc.sha256 === 'string'
      && Object.hasOwn(hashes, doc.path) && hashes[doc.path] !== doc.sha256) mismatch(doc.path);
  for (const item of Object.values(doc)) checkPackageRefs(item, hashes, mismatch);
}

function checkCoverage({ pool, manifest, fieldEvidence, missingEvidence }, issue) {
  const counts = { byReason: Object.fromEntries(MISSING_REASONS.map(reason => [reason, 0])), uncovered: null };
  const expected = new Map();
  const unmatchedPoolEvidence = new Map();
  for (const [i, d] of (pool?.directions ?? []).entries()) {
    for (const [j, candidate] of d.candidates.entries()) {
      for (const field of Object.keys(FIELD_REFS)) {
        expected.set(fieldKey({ directionId: d.directionId, code: candidate.code, field }), candidate);
      }
      for (const [k, entry] of candidate.research.fieldEvidence.entries()) {
        unmatchedPoolEvidence.set(entry, `/directions/${i}/candidates/${j}/research/fieldEvidence/${k}`);
      }
    }
  }
  const evidence = new Set(), missing = new Set();
  const sources = new Map();
  for (const source of fieldEvidence?.sources ?? []) {
    if (sources.has(source.path)) issue('SOURCE_BINDING_DUPLICATED', FILES.fieldEvidence, '/sources');
    sources.set(source.path, source);
  }
  for (const row of fieldEvidence?.rows ?? []) {
    const key = fieldKey(row);
    if (evidence.has(key)) issue('DUPLICATE_EVIDENCE', FILES.fieldEvidence, key);
    evidence.add(key);
    if (pool && !expected.has(key)) issue('UNEXPECTED_FIELD', FILES.fieldEvidence, key);
    const cutoff = manifest ? Date.parse(manifest.asOf) : null;
    const fetched = Date.parse(row.fetchedAt), from = Date.parse(row.validFrom), until = endOfValidity(row.validUntil);
    if (fetched > until || from > until || (cutoff !== null && (fetched > cutoff || from > cutoff || cutoff > until))) {
      issue('EVIDENCE_VALIDITY', FILES.fieldEvidence, key);
    }

    const candidate = expected.get(key);
    if (!candidate) continue;
    const { research } = candidate;
    const entry = research.fieldEvidence.find(e => e.jsonPointer === `/${row.field}`);
    if (entry) {
      unmatchedPoolEvidence.delete(entry);
      const locator = research.locator;
      if (!locator || (manifest && entry.locator.commit !== manifest.researchCommit)
        || entry.locator.repo !== locator.repo || entry.locator.commit !== locator.commit
        || !sameRef(entry.locator.artifactRef, candidate.researchSliceRef)
        || entry.locator.jsonPointer !== `${locator.jsonPointer}${entry.jsonPointer}`) {
        issue('FIELD_LOCATOR_MISMATCH', FILES.fieldEvidence, key);
      }
      const binding = sources.get(entry.rawRef.path);
      if (!sameRef(binding, entry.rawRef) || binding.url !== row.sourceUrl || binding.sha256 !== row.sourceSha256) {
        issue('SOURCE_BINDING_MISMATCH', FILES.fieldEvidence, key);
      }
    }
    if ((research.status !== 'complete' && !reviewPending(candidate))
        || research.producedAt === null
        || !sameRef(research.locator?.artifactRef, candidate.researchSliceRef)
        || (manifest && research.locator?.commit !== manifest.researchCommit)
        || research.researchVersionSha !== candidate.researchSliceRef.sha256
        || !sameRef(research[FIELD_REFS[row.field]], candidate.researchSliceRef)
        || !entry || entry.fieldKey !== row.field || entry.directionId !== row.directionId || entry.candidateCode !== row.code
        || !sameRef(entry.valueRef, candidate.researchSliceRef) || entry.rawRef.sha256 !== row.sourceSha256
        || (entry.reviewRef !== null && candidate.reviewRefs !== null
          && !candidate.reviewRefs.some(ref => sameRef(ref, entry.reviewRef)))
        || Date.parse(entry.fetchedAt) !== fetched || Date.parse(entry.validFrom) !== from
        || endOfValidity(entry.validUntil ?? '') !== until
        || (cutoff !== null && ([research.producedAt, research.reviewAvailableAt, research.availableAt, entry.sourceAvailableAt]
          .some(timestamp => timestamp !== null && Date.parse(timestamp) > cutoff)
          || (entry.invalidatedAt !== null && Date.parse(entry.invalidatedAt) <= cutoff)
          || (research.invalidatedAt !== null && Date.parse(research.invalidatedAt) <= cutoff)))) {
      issue('POOL_EVIDENCE_MISMATCH', FILES.fieldEvidence, key);
    }
  }
  for (const [entry, location] of unmatchedPoolEvidence) {
    issue('UNMATCHED_POOL_EVIDENCE', FILES.pool, location, entry.jsonPointer);
  }
  for (const row of missingEvidence?.rows ?? []) {
    const key = fieldKey(row);
    if (missing.has(key)) issue('DUPLICATE_MISSING_FIELD', FILES.missingEvidence, key);
    else counts.byReason[row.reason]++;
    missing.add(key);
    if (pool && !expected.has(key)) issue('UNEXPECTED_FIELD', FILES.missingEvidence, key);
    if (evidence.has(key)) issue('EVIDENCE_OVERLAP', FILES.missingEvidence, key);
    issue('MISSING_EVIDENCE', FILES.missingEvidence, key, row.reason);
  }
  if (pool && fieldEvidence && missingEvidence) {
    counts.uncovered = 0;
    for (const key of expected.keys()) {
      if (evidence.has(key) || missing.has(key)) continue;
      counts.uncovered++;
      issue('MISSING_EVIDENCE', FILES.fieldEvidence, key, 'uncovered');
    }
  }
  return counts;
}

function countRoster(pool, issue) {
  if (!Array.isArray(pool?.directions)) return { directions: null, stocks: null };
  const ids = new Set(), stocks = new Set(), memberships = new Set();
  for (const d of pool.directions) {
    if (!Number.isInteger(d?.directionId) || d.directionId < 1 || d.directionId > 20) continue;
    const id = String(d.directionId);
    if (ids.has(d.directionId)) issue('DUPLICATE_DIRECTION', FILES.pool, id);
    ids.add(d.directionId);
    if (!Array.isArray(d.candidates) || d.candidates.length !== 2) issue('CANDIDATE_COUNT', FILES.pool, id);
    for (const c of Array.isArray(d.candidates) ? d.candidates : []) {
      if (typeof c?.code !== 'string' || !/^\d{4}$/.test(c.code)) continue;
      if (stocks.has(c.code)) issue('DUPLICATE_STOCK', FILES.pool, `${id}/${c.code}`);
      stocks.add(c.code);
      const key = `${id}/${c.code}`;
      memberships.add(key);
      if (!R1_STOCKS.has(key)) issue('R1_UNEXPECTED_STOCK', FILES.pool, key);
      else if (R1_STOCKS.get(key) !== c.market) issue('R1_MARKET_MISMATCH', FILES.pool, key);
    }
  }
  for (const key of R1_STOCKS.keys()) {
    if (!memberships.has(key)) issue('R1_MISSING_STOCK', FILES.pool, key);
  }
  if (ids.size !== 20) issue('DIRECTION_COUNT', FILES.pool);
  if (stocks.size !== 40) issue('STOCK_COUNT', FILES.pool);
  return { directions: ids.size, stocks: stocks.size };
}

const ORIGINALS_DIR = 'originals';
const NO_DISCLOSURE = '已查官方原件，未見所需資訊';
const FACTOR_QUERIES = ['mops-conference', 'mops-material', 'issuer-conference', 'issuer-product'];
const PROFIT_QUERIES = ['mops-conference', 'mops-material', 'mops-financial', 'issuer-conference', 'issuer-event'];
const PROXY_KINDS = {
  漲: ['asp-change', 'asp-rise', 'announced-increase'],
  缺: ['lead-time-delta', 'lead-time-extension', 'full-utilization', 'full-capacity'],
  profitLink: ['event-milestone'],
};
const taipeiTime = ms => new Date(ms + 8 * 3600_000).toISOString();
const atHost = (url, domain) => {
  const host = new URL(url).hostname;
  return host === domain || host.endsWith(`.${domain}`);
};
const atMops = url => ['mops.twse.com.tw', 'mopsov.twse.com.tw', 'mops.tpex.org.tw'].some(host => atHost(url, host));
const atExchange = (url, market) => atHost(url, market === 'TWSE' ? 'twse.com.tw' : 'tpex.org.tw');
const stockKey = ({ directionId, code }) => `${directionId}/${code}`;

function verifyOriginals(root, sources, issue) {
  const directory = join(root, ORIGINALS_DIR);
  const expected = new Set(sources.map(source => `${source.sha256}.bin`));
  const verified = new Set();
  let entries;
  try {
    if (!lstatSync(directory).isDirectory()) throw new Error('originals must be a directory');
    entries = readdirSync(directory).sort();
  } catch (error) {
    if (error.code !== 'ENOENT' || expected.size) issue('ORIGINAL_DIRECTORY', FILES.fieldEvidence, '/sources');
    return verified;
  }
  for (const filename of entries) {
    if (!expected.has(filename)) issue('UNEXPECTED_ORIGINAL', FILES.fieldEvidence, filename);
  }
  for (const filename of [...expected].sort()) {
    let bytes;
    try { bytes = readRegular(join(directory, filename)); } catch { /* Missing or non-regular. */ }
    if (!bytes?.length || sha256(bytes) !== filename.slice(0, -4)) {
      issue('ORIGINAL_SHA_MISMATCH', FILES.fieldEvidence, filename);
    } else {
      verified.add(filename.slice(0, -4));
    }
  }
  return verified;
}

function sourceReader(root, doc, reviewRefs, asOf, issue) {
  const verified = verifyOriginals(root, [...doc.sources, ...reviewRefs], issue);
  const byPath = new Map(doc.sources.map(source => [source.path, source]));
  const byUrl = new Map();
  for (const source of doc.sources) {
    if (!byUrl.has(source.url)) byUrl.set(source.url, []);
    byUrl.get(source.url).push(source);
  }
  const expires = source => Math.min(endOfValidity(source.validUntil),
    source.invalidatedAt === null ? Infinity : Date.parse(source.invalidatedAt) - 1);
  const usable = (source, knownBy, validThrough) => {
    if (!source || !verified.has(source.sha256)) return false;
    const observed = Date.parse(source.firstObservedAt), fetched = Date.parse(source.fetchedAt);
    const published = source.publishedAt === null ? observed : Date.parse(source.publishedAt);
    return published <= observed && observed <= fetched && fetched <= knownBy && expires(source) >= validThrough;
  };
  const original = ref => {
    if (!verified.has(ref.sha256)) return null;
    try {
      const bytes = readRegular(join(root, ORIGINALS_DIR, `${ref.sha256}.bin`));
      return bytes && sha256(bytes) === ref.sha256 ? bytes : null;
    } catch { return null; }
  };
  return {
    expires,
    original,
    get(ref, knownBy = asOf, validThrough = asOf) {
      const source = byPath.get(ref?.path);
      return sameRef(source, ref) && usable(source, knownBy, validThrough) ? source : null;
    },
    valueSource(source, knownBy, validThrough) {
      const matches = byUrl.get(source.url) ?? [];
      const found = matches.filter(item => (!source.internalRef || item.path === source.internalRef)
        && usable(item, knownBy, validThrough));
      return found.length === 1 ? found[0] : null;
    },
    review(ref) {
      try {
        const bytes = original(ref);
        if (!bytes) return null;
        const review = parseJson(bytes);
        return validateV2Review(review) && !hasSyntheticMarker(review) ? review : null;
      } catch { return null; }
    },
  };
}

function queryReadbackIdentity(readback, read) {
  const bytes = read.original(readback);
  if (!bytes) return null;
  const url = new URL(readback.url.trim());
  url.hash = '';
  url.searchParams.sort();
  // Raw hashes still bind each file. Ignore formatting whitespace only for duplicate detection.
  let body;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\s+/gu, '');
  } catch {
    body = bytes.toString('latin1').replace(/[ \t\r\n\f\v]+/g, '');
  }
  return body ? { url: url.href, contentSha256: sha256(body) } : null;
}

// Bind what was read and approved, including original URL versions and both valuation observations.
// Review references themselves are excluded so the receipt can be written before its SHA exists.
export function intakeV2ReviewDigest(manifest, evidence, row) {
  const paths = new Set(), urls = new Set();
  const collect = (key, value) => {
    if (key === 'reviewRef') return undefined;
    if (typeof value?.path === 'string' && typeof value.sha256 === 'string') paths.add(value.path);
    if (typeof value?.url === 'string') {
      if (value.internalRef) paths.add(value.internalRef);
      else urls.add(value.url);
    }
    return value;
  };
  const observations = row.field === 'valuation'
    ? evidence.marketObservations.filter(stock => stock.directionId === row.directionId)
      .sort((a, b) => a.code.localeCompare(b.code, 'en'))
    : [];
  const reviewedValues = JSON.parse(JSON.stringify({ row, observations }, collect));
  const sources = evidence.sources.filter(source => paths.has(source.path) || urls.has(source.url)
    || (source.url === row.sourceUrl && source.sha256 === row.sourceSha256))
    .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  return sha256(canonicalJson({
    ...reviewedValues,
    sources,
    asOf: manifest.asOf,
    researchQuarter: manifest.researchQuarter,
    ...(row.field === 'valuation' && {
      valuationCutoff: manifest.valuationCutoff, valuationDate: manifest.valuationDate, valuationCalendars: manifest.valuationCalendars,
    }),
  }));
}

function verifyV2Review(manifest, evidence, row, candidate, entry, read, reject) {
  if (!entry?.reviewRef || !candidate) return null;
  const review = read.review(entry.reviewRef);
  const reviewedAt = Date.parse(review?.reviewedAt);
  const { producedAt, reviewAvailableAt } = candidate.research;
  if (!review || review.directionId !== row.directionId || review.code !== row.code || review.market !== candidate.market
    || review.researchCommit !== manifest.researchCommit || review.sliceSha256 !== candidate.researchSliceRef.sha256
    || producedAt === null || reviewedAt < Date.parse(producedAt) || reviewedAt > Date.parse(manifest.asOf)
    || (reviewAvailableAt !== null && reviewedAt > Date.parse(reviewAvailableAt))
    || (candidate.reviewRefs !== null && !candidate.reviewRefs.some(ref => sameRef(ref, entry.reviewRef)))
    || [entry.rawRef.sha256, entry.valueRef.sha256].includes(entry.reviewRef.sha256)
    || review.groups[row.field] !== intakeV2ReviewDigest(manifest, evidence, row)) {
    reject('V2_REVIEW_RECEIPT_MISMATCH', fieldKey(row));
    return null;
  }
  return reviewedAt;
}

function reviewed(candidate, entry, ref, after) {
  return sameRef(entry?.reviewRef, ref) && candidate?.reviewRefs?.some(review => sameRef(review, ref))
    && ref.sha256 !== entry.rawRef.sha256 && ref.sha256 !== entry.valueRef.sha256
    && candidate.research.reviewAvailableAt !== null && Date.parse(candidate.research.reviewAvailableAt) >= after;
}

function quarterIndex(date) {
  return Number(date.slice(0, 4)) * 4 + Math.floor((Number(date.slice(5, 7)) - 1) / 3);
}

function quarterDate(index, end = false) {
  const month = index % 4 * 3 + (end ? 3 : 1);
  const day = end && month !== 6 && month !== 9 ? '31' : end ? '30' : '01';
  return `${String(Math.floor(index / 4)).padStart(4, '0')}-${String(month).padStart(2, '0')}-${day}`;
}

function ratio(n, d) {
  let a = n < 0n ? -n : n, b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  return `${n / a}/${d / a}`;
}

const decimal = value => parseExact(decimalExact(value));
const positive = value => value !== null && decimal(value).n > 0n;

function proxyMatches(proxy, asOfDate) {
  const { kind, inputs, result, periodStart, periodEnd, unit } = proxy;
  switch (kind) {
    case 'asp-change': {
      const before = decimal(inputs.previous), after = decimal(inputs.current);
      const change = after.n * before.d - before.n * after.d;
      return before.n > 0n && change > 0n && inputs.baseStart <= inputs.baseEnd && inputs.baseEnd < periodStart
        && result === ratio(100n * change, after.d * before.n);
    }
    case 'announced-increase':
      return unit === '%' && positive(inputs.percent) && result === decimalExact(inputs.percent);
    case 'lead-time-delta': {
      const before = decimal(inputs.previousWeeks), after = decimal(inputs.currentWeeks);
      const delta = after.n * before.d - before.n * after.d;
      return unit === 'week' && before.n > 0n && delta > 0n && result === ratio(delta, after.d * before.d);
    }
    case 'full-utilization':
      return unit === '%' && decimalExact(inputs.percent) === '100/1' && result === '100/1';
    case 'asp-rise':
    case 'lead-time-extension':
    case 'full-capacity':
      return true; // The schema fixes the result. The reviewer confirms the quoted observation.
    case 'event-milestone': {
      const index = inputs.date.includes('-Q')
        ? Number(inputs.date.slice(0, 4)) * 4 + Number(inputs.date.at(-1)) - 1 : null;
      const earliest = index === null ? (inputs.date + '-01-01').slice(0, 10) : quarterDate(index);
      const withinEnd = index === null ? periodStart.slice(0, inputs.date.length) <= inputs.date
        : periodStart <= quarterDate(index, true);
      return result === inputs.date && unit === 'date' && earliest <= periodEnd && withinEnd
        && (inputs.timing !== 'actual' || earliest <= asOfDate)
        && (inputs.milestone === 'recognition') === (inputs.recognitionBasis !== null);
    }
    default:
      return false;
  }
}

function disclosureSummary({ field, disclosure, row, candidate, entry, manifest, asOf, verifiedReviewAt, read, reject }) {
  const profit = field === 'profitLink';
  const value = profit ? row.value : row.value[field];
  const score = profit ? (value.profitLink ? 6 : 0) : value.level * (field === '漲' ? 14 : 16);
  const validThrough = endOfValidity(value.validUntil);
  const location = `${fieldKey(row)}/${field}`;
  if (disclosure.status === 'direct') {
    const knownBy = verifiedReviewAt ?? asOf;
    if (!disclosure.originals.every(ref => {
      const source = read.get(ref, knownBy, validThrough);
      return source && value.sources.some(valueSource => sameRef(read.valueSource(valueSource, knownBy, validThrough), source));
    })) reject('DIRECT_ORIGINAL_UNVERIFIED', location);
    return { status: 'direct', points: score };
  }

  const { proxy } = disclosure;
  const asOfDate = taipeiTime(asOf).slice(0, 10);
  const reviewAt = verifiedReviewAt ?? NaN;
  const required = profit ? PROFIT_QUERIES : FACTOR_QUERIES;
  const submitted = new Map(disclosure.queries.map(query => [query.entrance, query]));
  let from;
  if (profit) {
    const event = read.get(disclosure.eventAnnouncement, reviewAt, validThrough);
    if (!value.event || !event || !(atMops(event.url) || atHost(event.url, disclosure.issuerHost))
      || !value.sources.some(source => source.url === event.url)) reject('DISCLOSURE_EVENT_UNVERIFIED', location);
    else from = taipeiTime(Date.parse(event.publishedAt ?? event.firstObservedAt)).slice(0, 10);
  } else {
    const quarter = Number(manifest.researchQuarter.slice(0, 4)) * 4 + Number(manifest.researchQuarter.at(-1)) - 1;
    from = quarterDate(quarter - 1);
    if (asOfDate > quarterDate(quarter, true)) reject('DISCLOSURE_RESEARCH_QUARTER', location);
    if (proxy?.kind === 'asp-change' && proxy.inputs.baseStart < from) {
      from = quarterDate(quarterIndex(proxy.inputs.baseStart));
    }
    if (disclosure.eventAnnouncement) reject('DISCLOSURE_EVENT_UNEXPECTED', location);
  }
  if (disclosure.queries.length !== required.length) reject('DISCLOSURE_QUERY_ENTRANCES', location);
  const readbackUrls = new Set();
  const readbackHashes = new Set();
  for (const entrance of required) {
    const query = submitted.get(entrance);
    const queryAt = Date.parse(query?.queriedAt);
    if (!query || !from || query.from > from || query.from > query.through || query.through !== asOfDate
      || taipeiTime(queryAt).slice(0, 10) !== asOfDate || queryAt > asOf || queryAt > reviewAt) {
      reject('DISCLOSURE_QUERY_INCOMPLETE', `${location}/${entrance}`);
      continue;
    }
    const readback = read.get(query.readback, queryAt, validThrough);
    const identity = readback && queryReadbackIdentity(readback, read);
    const originals = query.originals.map(ref => read.get(ref, queryAt, validThrough));
    const correctHost = url => entrance.startsWith('mops-') ? atMops(url) : atHost(url, disclosure.issuerHost);
    if (!identity || !correctHost(identity.url) || readbackUrls.has(identity.url) || readbackHashes.has(identity.contentSha256)
      || (query.result === 'read' && originals.length === 0)
      || originals.some(source => !source || !(atMops(source.url) || atHost(source.url, disclosure.issuerHost)))) {
      reject('DISCLOSURE_QUERY_UNVERIFIED', `${location}/${entrance}`);
    }
    if (identity) {
      readbackUrls.add(identity.url);
      readbackHashes.add(identity.contentSha256);
    }
  }
  if (!(reviewAt >= Math.max(...disclosure.queries.map(q => Date.parse(q.queriedAt))))
    || !reviewed(candidate, entry, disclosure.reviewRef, reviewAt)) {
    reject('DISCLOSURE_REVIEW_UNVERIFIED', location);
  }
  if (disclosure.recheck.date <= asOfDate || validThrough > endOfValidity(disclosure.recheck.date)) {
    reject('DISCLOSURE_RECHECK_REQUIRED', location);
  }
  const expectedScore = proxy && !profit ? (field === '漲' ? 7 : 8) : 0;
  if (score !== expectedScore) reject('DISCLOSURE_POINTS_MISMATCH', location);
  if (proxy) {
    const allowed = profit ? PROFIT_QUERIES : field === '漲'
      ? ['mops-conference', 'mops-material', 'issuer-conference'] : FACTOR_QUERIES;
    const inReadQuery = disclosure.queries.some(q => allowed.includes(q.entrance) && q.result === 'read'
      && q.originals.some(ref => sameRef(ref, proxy.original)));
    if (!inReadQuery || !read.get(proxy.original, reviewAt, validThrough)
      || !PROXY_KINDS[field].includes(proxy.kind) || proxy.periodStart > proxy.periodEnd
      || (!profit && proxy.kind !== 'announced-increase' && proxy.periodEnd > asOfDate) || !proxyMatches(proxy, asOfDate)) {
      reject('DISCLOSURE_PROXY_UNVERIFIED', location);
    }
  }
  return { status: disclosure.status, points: expectedScore, proxy: proxy?.kind ?? null,
    message: proxy ? '代理值' : NO_DISCLOSURE };
}

function valuationDay(manifest, reject) {
  try {
    const calendars = manifest.valuationCalendars.map(readFixedCalendar).sort((a, b) => a.year - b.year);
    if (new Set(calendars.map(c => c.year)).size !== calendars.length) throw new Error('duplicate calendar year');
    const cutoff = Date.parse(manifest.valuationCutoff);
    if (cutoff > Date.parse(manifest.asOf)) throw new Error('cutoff after asOf');
    const civil = taipeiTime(cutoff);
    let midnight = Date.parse(civil.slice(0, 10));
    if (civil.slice(11, 19) < '13:30:00') midnight -= 86400_000;
    const calendar = calendars.length === 1 ? calendars[0] : { schema: 'imap.calendar-set/v1', calendars };
    for (let i = 0; i < 32; i++, midnight -= 86400_000) {
      const date = new Date(midnight).toISOString().slice(0, 10);
      if (isTradeDate(date, calendar)) {
        if (date !== manifest.valuationDate) reject('VALUATION_DATE_MISMATCH', '/valuationDate', date, FILES.manifest);
        return;
      }
    }
  } catch { /* Missing or unverified calendar coverage. */ }
  reject('VALUATION_CALENDAR_UNVERIFIED', '/valuationCalendars', null, FILES.manifest);
}

function matchesPublished(close, eps, multiple, { decimals, rounding }) {
  const price = decimal(close), published = decimal(multiple);
  const scale = 10n ** BigInt(decimals);
  const n = price.n * eps.d * scale, d = price.d * eps.n;
  let units = n / d;
  const twiceRemainder = n % d * 2n;
  if (rounding !== 'truncate' && (twiceRemainder > d
    || (twiceRemainder === d && (rounding === 'half-up' || units % 2n !== 0n)))) units++;
  return (multiple.split('.')[1]?.length ?? 0) === decimals && units * published.d === published.n * scale;
}

function officialPeDate(url, market, date) {
  const table = new URL(url);
  const route = market === 'TWSE' ? /\/BWIBBU_d\/?$/i : /\/peQryDate\/?$/i;
  const queryDates = table.searchParams.getAll('date');
  if (!atExchange(url, market) || !route.test(table.pathname) || queryDates.length !== 1) return false;
  const day = queryDates[0].replace(/[-/]/g, '');
  const rocDay = `${Number(date.slice(0, 4)) - 1911}${date.slice(5, 7)}${date.slice(8)}`;
  return day === date.replaceAll('-', '') || day === rocDay;
}

function peColumns(fields, market) {
  if (!Array.isArray(fields) || !fields.every(field => typeof field === 'string')) return null;
  const headers = fields.map(field => field.normalize('NFKC').replace(/\s+/gu, ''));
  const codeColumn = market === 'TWSE' ? '證券代號' : '股票代號';
  if (![codeColumn, '本益比', '股價淨值比', '殖利率(%)']
    .every(label => headers.filter(header => header === label).length === 1)) return null;
  return { code: headers.indexOf(codeColumn), multiple: headers.indexOf('本益比') };
}

const htmlChildren = (node, ...tags) => (node.childNodes ?? []).filter(child => tags.includes(child.tagName));
const htmlText = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(htmlText).join('');

function htmlPeTable(text, market, date) {
  const tables = [];
  const walk = node => {
    if (node.tagName === 'table') tables.push(node);
    for (const child of node.childNodes ?? []) walk(child);
  };
  walk(parseHtml(text));
  const [year, month, day] = date.split('-').map(Number);
  const reports = tables.flatMap(table => {
    const headers = htmlChildren(table, 'thead').flatMap(head => htmlChildren(head, 'tr'));
    const fields = headers.map(row => htmlChildren(row, 'th', 'td').map(htmlText))
      .filter(field => peColumns(field, market));
    if (fields.length !== 1) return [];
    const headings = [...htmlChildren(table, 'caption'), ...headers.flatMap(row => htmlChildren(row, 'th', 'td'))]
      .map(cell => htmlText(cell).normalize('NFKC'));
    const heading = headings.join(' ');
    const dates = [...heading.matchAll(/(?:^|\D)(\d{3,4})\s*[年/-]\s*(\d{1,2})\s*[月/-]\s*(\d{1,2})(?!\d)/g)];
    if (dates.length !== 1 || ![year, year - 1911].includes(Number(dates[0][1]))
      || Number(dates[0][2]) !== month || Number(dates[0][3]) !== day) return [];
    const rows = htmlChildren(table, 'tbody').flatMap(body => htmlChildren(body, 'tr'))
      .map(row => htmlChildren(row, 'th', 'td').map(htmlText));
    // TWSE's HTML heading does not identify the industry selection. Use JSON to prove an absent row there.
    const fullMarket = market === 'TPEx' && (heading.match(/產業類別\s*:/g)?.length ?? 0) === 1
      && headings.some(cell => /產業類別\s*:\s*全部產業\s*$/.test(cell));
    return [{ fields: fields[0], rows, fullMarket }];
  });
  return reports.length === 1 ? reports[0] : null;
}

function jsonPeTable(text, market, date) {
  const doc = parseJson(text);
  if (typeof doc?.stat !== 'string' || doc.stat.toLowerCase() !== 'ok' || doc.date !== date.replaceAll('-', '')) return null;
  if (market === 'TWSE' && doc.selectType !== undefined && doc.selectType !== 'ALL') return null;
  const tables = market === 'TWSE' ? [doc] : doc.tables;
  if (!Array.isArray(tables)) return null;
  const matches = tables.filter(table => peColumns(table?.fields, market));
  if (matches.length !== 1) return null;
  const [{ fields, data: rows, total, totalCount, stkCategory }] = matches;
  const count = market === 'TWSE' ? total : totalCount;
  const fullMarket = market === 'TWSE' ? doc.selectType === 'ALL' : stkCategory === '全部產業';
  return Array.isArray(rows) && count === rows.length ? { fields, rows, fullMarket } : null;
}

function officialPeRows(bytes, market, date) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
    const table = text.startsWith('<') ? htmlPeTable(text, market, date) : jsonPeTable(text, market, date);
    if (!table?.rows.length) return null;
    const columns = peColumns(table.fields, market);
    const rows = new Map();
    for (const cells of table.rows) {
      if (!Array.isArray(cells) || cells.length !== table.fields.length || typeof cells[columns.code] !== 'string'
        || typeof cells[columns.multiple] !== 'string') return null;
      const code = cells[columns.code].trim();
      const published = cells[columns.multiple].trim();
      // The table may contain non-R1 instruments with longer stock codes.
      if (!code) return null;
      let value = null;
      if (!['', '-', '--', 'N/A'].includes(published.toUpperCase())) {
        const decimalPattern = /^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/;
        if (!decimalPattern.test(published)) return null;
        value = published.replaceAll(',', '');
      }
      if (!rows.has(code)) rows.set(code, []);
      rows.get(code).push(value);
    }
    return { rows, fullMarket: table.fullMarket };
  } catch { return null; }
}

function readMarketObservation(row, manifest, read, peTables, reject) {
  const { market, date, dailyTable, closeOriginal, rowsFound, multiple, close, denominator, missingReason } = row;
  const key = stockKey(row);
  const cutoff = Date.parse(manifest.valuationCutoff);
  let validUntil = Infinity;
  const captured = ref => {
    const source = read.get(ref, cutoff);
    if (source) validUntil = Math.min(validUntil, read.expires(source));
    return source;
  };
  const fromExchange = ref => {
    const source = captured(ref);
    return source && atExchange(source.url, market);
  };
  const table = captured(dailyTable);
  const closeVerified = fromExchange(closeOriginal);
  let official = null;
  if (table && officialPeDate(table.url, market, date) && dailyTable.date === date && dailyTable.code === row.code && closeVerified) {
    const tableKey = `${market}/${date}/${table.sha256}`;
    if (!peTables.has(tableKey)) {
      const bytes = read.original(table);
      peTables.set(tableKey, bytes ? officialPeRows(bytes, market, date) : null);
    }
    official = peTables.get(tableKey);
  }
  if (!official) {
    reject('VALUATION_OFFICIAL_TABLE_UNVERIFIED', key);
  }
  const published = official?.rows.get(row.code) ?? [];
  const publishedMultiple = published[0] ?? null;
  const selectors = table && new URL(table.url).searchParams.getAll('selectType');
  const coversStock = published.length > 0 || (official?.fullMarket
    && (market === 'TPEx' || selectors.length === 0 || (selectors.length === 1 && selectors[0] === 'ALL')));
  const tableVerified = official !== null && coversStock
    && published.length <= 1 && published.length === rowsFound && publishedMultiple === multiple;
  if (official && !coversStock && rowsFound === 0) {
    reject('VALUATION_TABLE_SCOPE_INSUFFICIENT', key);
  } else if (official && !tableVerified) {
    reject('VALUATION_OFFICIAL_ROW_MISMATCH', key, { rowsFound: published.length, multiple: publishedMultiple });
  }
  if (date !== manifest.valuationDate) reject('VALUATION_DATE_MISMATCH', key, date);
  if (rowsFound > 1 || (rowsFound === 0 && multiple !== null)) reject('VALUATION_DAILY_ROW_INVALID', key);

  let eps = null;
  if (!denominator && positive(multiple) && positive(close)) reject('VALUATION_DENOMINATOR_UNVERIFIED', key);
  if (denominator) {
    const { periodEnd, quarters } = denominator;
    const index = quarterIndex(periodEnd);
    if (!fromExchange(denominator.rules) || !fromExchange(denominator.appliedWindow)) {
      reject('VALUATION_DENOMINATOR_UNVERIFIED', key);
    }
    if (periodEnd !== quarterDate(index, true) || periodEnd >= date || quarters.some((quarter, i) => {
      const eligible = Date.parse(quarter.eligibleFrom);
      const source = captured(quarter.original);
      const available = source && Date.parse(source.publishedAt ?? source.firstObservedAt);
      return quarter.periodEnd !== quarterDate(index - 3 + i, true) || eligible < available
        || eligible < Date.parse(`${quarter.periodEnd}T00:00:00+08:00`)
        || eligible > Math.min(endOfValidity(date), cutoff)
        || !source || !(atMops(source.url) || atExchange(source.url, market));
    })) reject('VALUATION_EPS_WINDOW_INVALID', key);
    eps = quarters.map(q => decimal(q.eps))
      .reduce((a, b) => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d }), { n: 0n, d: 1n });
    if (positive(multiple) && positive(close) && (eps.n <= 0n || !matchesPublished(close, eps, multiple, denominator))) {
      reject('VALUATION_MULTIPLE_RECOMPUTE', key);
    }
  }
  const usable = positive(multiple) && positive(close) && eps?.n > 0n;
  if (usable ? missingReason !== null : missingReason === null) reject('VALUATION_MISSING_REASON', key);
  return { row, eps, usable, validUntil, tableVerified };
}

function compareValuation(row, target, peer, manifest, reject) {
  const key = stockKey(row);
  const { value, comparison } = row;
  const { denominator } = target.row;
  const peerDenominator = peer.row.denominator;
  if (endOfValidity(value.validUntil) > Math.min(target.validUntil, peer.validUntil)) {
    reject('VALUATION_OUTLASTS_ORIGINAL', key);
  }
  if (denominator && peerDenominator && denominator.periodEnd !== peerDenominator.periodEnd) {
    reject('VALUATION_EPS_WINDOW_MISMATCH', key, peerDenominator.periodEnd);
  }
  const comparable = target.usable && peer.usable && comparison.businessComparable
    && denominator.scope === peerDenominator.scope && denominator.epsBasis === peerDenominator.epsBasis;
  const common = { cutoff: manifest.valuationCutoff, date: manifest.valuationDate, peerCode: peer.row.code,
    peerMarket: peer.row.market, epsPeriodEnd: denominator?.periodEnd ?? null, quality: 'research' };
  if (!comparable) {
    if (value.method !== 'none' || value.comparable !== false || !value.sources.length) {
      reject('VALUATION_EXPECTED_NOT_COMPARABLE', key);
    }
    return { ...common, comparable: false, eligibleSamples: 0, multiple: null, benchmarkPrice: null,
      upsidePctAtObservation: null, points: 0 };
  }
  const { n, d } = target.eps;
  if (value.method !== 'pe' || value.comparable !== true || value.quality !== 'research'
    || value.eps.window !== 'four-quarter' || value.eps.periodEnd !== denominator.periodEnd
    || value.eps.dilution !== denominator.epsBasis
    || !/^(0|[1-9]\d*)(\.\d+)?$/.test(value.eps.value) || value.eps.value.length > 40
    || decimalExact(value.eps.value) !== ratio(n, d)
    || value.multiple.value !== peer.row.multiple) reject('VALUATION_EXPECTED_PEER_MULTIPLE', key);
  const m = decimal(peer.row.multiple), close = decimal(target.row.close);
  const numerator = n * m.n, divisor = d * m.d;
  return { ...common, comparable: true, eligibleSamples: 1, multiple: peer.row.multiple,
    benchmarkPrice: ratio(numerator, divisor), upsidePctAtObservation: ratio(100n * (numerator * close.d - divisor * close.n), divisor * close.n) };
}

function checkV2(root, { manifest, fieldEvidence, pool }, issue) {
  const disclosures = {}, valuations = {};
  const reject = (code, location, detail = null, file = FILES.fieldEvidence) => issue(code, file, location, detail);
  if (!manifest || !fieldEvidence) return { disclosures, valuations };

  const asOf = Date.parse(manifest.asOf);
  const candidates = new Map((pool?.directions ?? []).flatMap(d => d.candidates.map(c => [`${d.directionId}/${c.code}`, c])));
  const entries = fieldEvidence.rows.map(row => {
    const candidate = candidates.get(stockKey(row));
    return candidate?.research.fieldEvidence.find(e => e.jsonPointer === `/${row.field}`);
  });
  const reviewRefs = entries.flatMap(entry => entry?.reviewRef ? [entry.reviewRef] : []);
  const read = sourceReader(root, fieldEvidence, reviewRefs, asOf, issue);
  valuationDay(manifest, reject);
  const observations = new Map();
  const peTables = new Map();
  const businessByDirection = new Map();
  for (const row of fieldEvidence.marketObservations) {
    const key = stockKey(row);
    if (row.directionId === FINANCIAL_DIRECTION || R1_STOCKS.get(key) !== row.market || observations.has(key)) {
      reject('VALUATION_OBSERVATION_IDENTITY', key);
      continue;
    }
    observations.set(key, readMarketObservation(row, manifest, read, peTables, reject));
  }

  for (const [index, row] of fieldEvidence.rows.entries()) {
    const key = stockKey(row), location = fieldKey(row);
    const candidate = candidates.get(key);
    const entry = entries[index];
    const verifiedReviewAt = verifyV2Review(manifest, fieldEvidence, row, candidate, entry, read, reject);
    const knownBy = verifiedReviewAt ?? asOf;
    const rowUntil = endOfValidity(row.validUntil);
    const rowSource = read.get(entry?.rawRef, knownBy, rowUntil);
    if (!rowSource || Date.parse(rowSource.fetchedAt) !== Date.parse(row.fetchedAt)
      || Date.parse(rowSource.publishedAt ?? rowSource.firstObservedAt) !== Date.parse(entry.sourceAvailableAt)) {
      reject('V2_GROUP_ORIGINAL_UNVERIFIED', location);
    }

    const values = row.field === 'factors' ? Object.values(row.value) : row.field === 'headlineTemplate' ? [] : [row.value];
    for (const value of values) {
      const validThrough = endOfValidity(value.validUntil);
      if (validThrough < rowUntil || !value.sources.every(source => read.valueSource(source, knownBy, validThrough)
        && (!source.validUntil || endOfValidity(source.validUntil) >= validThrough))) reject('V2_VALUE_ORIGINAL_UNVERIFIED', location);
    }
    if (row.field === 'factors' && [row.value.轉, row.value.財].some(value => !value.sources.length)) {
      reject('V2_REQUIRED_FACTOR_ORIGINAL', location);
    }
    if (row.disclosures) {
      disclosures[key] ??= {};
      for (const [field, disclosure] of Object.entries(row.disclosures)) {
        disclosures[key][field] = disclosureSummary({ field, disclosure, row, candidate, entry, manifest, asOf, verifiedReviewAt, read, reject });
      }
    }
    if (row.field !== 'valuation') continue;
    if (row.directionId === FINANCIAL_DIRECTION) {
      if (row.comparison || !['pb', 'none'].includes(row.value.method) || !row.value.sources.length) {
        reject('VALUATION_FINANCIAL_PB_REQUIRED', key);
      }
      continue;
    }
    const expectedPeer = R1_DIRECTIONS.get(row.directionId)?.find(stock => stock.code !== row.code);
    const { comparison } = row;
    if (!comparison || expectedPeer?.code !== comparison.peerCode || expectedPeer.market !== comparison.peerMarket
      || verifiedReviewAt === null || verifiedReviewAt < Date.parse(manifest.valuationCutoff)
      || !reviewed(candidate, entry, comparison.reviewRef, verifiedReviewAt)) {
      reject('VALUATION_PEER_UNVERIFIED', key);
      continue;
    }
    const previousComparison = businessByDirection.get(row.directionId);
    if (previousComparison !== undefined && previousComparison !== comparison.businessComparable) {
      reject('VALUATION_BUSINESS_COMPARISON_MISMATCH', key);
    }
    businessByDirection.set(row.directionId, comparison.businessComparable);
    const target = observations.get(key), peer = observations.get(`${row.directionId}/${comparison.peerCode}`);
    if (!target || !peer) { reject('VALUATION_OBSERVATION_REQUIRED', key); continue; }
    if (!target.tableVerified || !peer.tableVerified) continue;
    valuations[key] = compareValuation(row, target, peer, manifest, reject);
  }
  return { disclosures, valuations };
}

export function checkResearchIntake(root) {
  const hashes = Object.fromEntries(Object.values(FILES).map(file => [file, null]));
  const parsed = {}, valid = {}, reasons = [];
  const issue = (code, file = null, location = null, detail = null) => reasons.push({ code, file, location, detail });
  let entries, v2 = false;
  try {
    if (!lstatSync(root).isDirectory()) throw new Error();
    entries = new Set(readdirSync(root));
  } catch { issue('PACKAGE_DIRECTORY'); }

  if (entries) {
    for (const [kind, file] of Object.entries(FILES)) {
      if (!entries.has(file)) { issue('FILE_MISSING', file); continue; }
      let bytes;
      try { bytes = readRegular(join(root, file)); } catch { /* Report a fixed reason below. */ }
      if (!bytes) { issue('FILE_UNREADABLE', file); continue; }
      hashes[file] = sha256(bytes);
      try { parsed[kind] = parseJson(bytes); } catch { issue('INVALID_JSON', file); continue; }
      const doc = parsed[kind];
      if (kind === 'manifest') v2 = doc?.schema === V2_SCHEMAS.manifest || doc?.version === 2;
      if (hasSyntheticMarker(doc)) issue('SYNTHETIC_MARKER', file);
      const draft = DRAFT_VALIDATE[kind] && pendingSlots(kind, doc).length > 0;
      if (CORE.has(kind) && !draft) {
        try { validateContract(kind, doc); } catch (error) {
          if (error.code !== 'ROTATION_SCHEMA') issue(error.code ?? 'SCHEMA_INVALID', file);
          else issue('SCHEMA_INVALID', file, null, error.message.slice('ROTATION_SCHEMA: '.length));
          continue;
        }
      } else {
        const validate = draft ? DRAFT_VALIDATE[kind] : (v2 && INTAKE_V2_VALIDATE[kind]) || INTAKE_VALIDATE[kind];
        if (!validate(doc)) {
          for (const error of validate.errors) {
            issue('SCHEMA_INVALID', file, error.instancePath || '/', error.params.missingProperty ?? error.keyword);
          }
          continue;
        }
      }
      if (CORE.has(kind) && doc.provenance !== PROVENANCE) issue('RESEARCH_PROVENANCE_REQUIRED', file, '/provenance');
      if (draft && kind === 'pool') validateDraftPool(doc, issue);
      valid[kind] = doc;
    }
    if ([...entries].some(file => !Object.hasOwn(hashes, file) && !(v2 && file === ORIGINALS_DIR))) {
      reasons.unshift({ code: 'UNEXPECTED_PACKAGE_ENTRY', file: null, location: null, detail: null });
    }
  }
  const { manifest } = valid;
  if (manifest) {
    for (const [file, sha] of Object.entries(manifest.files)) {
      if (hashes[file] !== sha) issue('SHA_MISMATCH', file);
    }
  }
  for (const [kind, doc] of Object.entries(valid)) {
    if (CORE.has(kind) || kind === 'baseline') {
      checkPackageRefs(doc, hashes, path => issue('REF_MISMATCH', FILES[kind], path));
    }
  }

  const roster = countRoster(parsed.pool, issue);
  validateProposal(valid, hashes, issue);
  const missingEvidence = checkCoverage(valid, issue);
  const pendingFields = checkPending(valid, issue);
  const v2Evidence = v2 ? checkV2(root, valid, issue) : null;
  return {
    schema: v2 ? 'imap.rotation-research-intake-receipt/v2' : 'imap.rotation-research-intake-receipt/v1',
    result: reasons.length > 0 ? 'RETURN' : pendingFields.length > 0 ? 'PASS_PENDING' : 'PASS',
    meaning: {
      PASS: 'Format, byte bindings and evidence coverage are complete for the next review. No approval or activation is granted.',
      PASS_PENDING: 'Format, byte bindings and evidence coverage passed. Listed fields are still pending. Shadow preparation only. No sign-off or activation.',
      RETURN: 'The package needs correction before it can proceed.',
    },
    contractCommit: CONTRACT_COMMIT,
    r1Source,
    researchCommit: manifest?.researchCommit ?? null,
    asOf: manifest?.asOf ?? null,
    schemas: v2 ? V2_SCHEMAS : SCHEMAS,
    files: hashes,
    roster,
    missingEvidence,
    pendingFields,
    reasons,
    ...(v2 ? v2Evidence : {}),
  };
}

if (isMainModule(import.meta.url)) {
  const [root, ...rest] = process.argv.slice(2);
  if (!root || rest.length) {
    process.stderr.write('Usage: node scripts/imap/rotation-research-intake.mjs <package-directory>\n');
    process.exitCode = 2;
  } else {
    const receipt = checkResearchIntake(root);
    process.stdout.write(canonicalJson(receipt));
    process.exitCode = { PASS: 0, RETURN: 1, PASS_PENDING: 3 }[receipt.result];
  }
}
