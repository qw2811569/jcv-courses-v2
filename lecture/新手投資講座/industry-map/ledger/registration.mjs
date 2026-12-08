import { readFileSync, readdirSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { checkApproval } from '../pipeline/approval-gate.mjs';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { appendRecord, readRecords, withLedgerWriter } from './store.mjs';
import { diagnosticWindow, expirySubjects, makeRule, measurementApprovalSha256, defaultConfig } from './rules.mjs';
import { valuationInput } from './recompute.mjs';
import { registerRanking, approvedRanking } from './ranking.mjs';
import { hashObject } from './accepted-snapshot.mjs';

const imap = 'lecture/新手投資講座/industry-map';
export function approvalEvidence(input, repositoryRoot) {
  const checked = checkApproval({ bundle: input.judgment, bundleBytes: input.judgmentBytes, rubricBytes: input.rubricBytes, root: repositoryRoot, evaluationDate: input.evaluationDate, runDate: input.runDate });
  const dir = join(repositoryRoot, imap, 'research/approvals');
  const approvalBytes = readdirSync(dir).filter(name => name.endsWith('.json')).map(name => readFileSync(join(dir, name), 'utf8')).find(bytes => canonicalJson(JSON.parse(bytes)) === canonicalJson(checked.approval));
  if (!approvalBytes) throw new Error('approval unavailable');
  const lineageSha256 = []; let bundle = input.judgment;
  while (bundle.basedOn) {
    const ref = bundle.basedOn, path = resolve(repositoryRoot, ref.path), rel = relative(resolve(repositoryRoot), path);
    if (rel.startsWith('..') || isAbsolute(rel) || lineageSha256.includes(ref.sha256)) throw new Error('lineage invalid');
    const bytes = readFileSync(path, 'utf8'); if (sha256(bytes) !== ref.sha256) throw new Error('lineage hash mismatch');
    lineageSha256.push(ref.sha256); bundle = JSON.parse(bytes);
  }
  return { bundleSha256: checked.bundleSha256, approvalSha256: sha256(approvalBytes), approvalDecidedAt: checked.approvedAt + 'T00:00:00+08:00', approvalBytes, lineageSha256 };
}
function prospectiveApproval(config, evidence, now) {
  if (!approvedRanking(config, now) || !Number.isFinite(Date.parse(now))) return false;
  const approvedAt = Date.parse(evidence.approvalDecidedAt);
  if (!Number.isFinite(approvedAt) || approvedAt > Date.parse(now)) return false;
  if (config.aEffectiveFrom !== undefined) {
    const effectiveAt = Date.parse(config.aEffectiveFrom);
    if (!Number.isFinite(effectiveAt) || approvedAt < effectiveAt || Date.parse(now) < effectiveAt) return false;
  }
  return true;
}
async function unknownPendingAdoption(root, bundleSha256, intents, completed) {
  if (!root) return true;
  const dir = join(root, 'runs/ledger-adoptions');
  let names;
  try { names = await readdir(dir); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  for (const name of names.filter(name => /^[a-f0-9]{64}\.json$/.test(name))) {
    const outboxKey = name.slice(0, -5);
    if (completed.has(outboxKey)) continue;
    const pending = JSON.parse(await readFile(join(dir, name), 'utf8'));
    if (sha256(pending.input.judgmentBytes) !== bundleSha256) continue;
    if (!intents.some(row => row.value.outboxKey === outboxKey && Date.parse(row.value.requestedAt) === Date.parse(pending.now))) return true;
  }
  return false;
}
/** Durable outbox captured immediately after the existing approval gate; repeated daily runs do not create adoption events. */
export async function captureAdoption({ root, ledgerRoot, input, repositoryRoot, now, config = defaultConfig(), retry = false }) {
  const evidence = approvalEvidence(input, repositoryRoot);
  const { decidedAt, validFrom, validUntil, supersedes, ...scope } = JSON.parse(evidence.approvalBytes);
  const key = hashObject([evidence.bundleSha256, scope]);
  const outboxKey = sha256(input.judgmentBytes + canonicalJson(JSON.parse(evidence.approvalBytes)));
  if (!retry) {
    const intents = await readRecords(ledgerRoot, 'adoption-intent');
    const completed = new Set((await readRecords(ledgerRoot, 'outbox-completed')).map(row => row.value.outboxKey));
    const aEligibilityUnknown = await unknownPendingAdoption(root, evidence.bundleSha256, intents, completed);
    // Admission outbox only: atomic immutable append before acquiring the formal ledger writer.
    // Preserve the original switch even if the writer is temporarily unavailable.
    await appendRecord(ledgerRoot, 'adoption-intent', { schema: 'imap.adoption-intent/v1', key, outboxKey, requestedAt: now,
      aMeasurementApprovalSha256: !aEligibilityUnknown && prospectiveApproval(config, evidence, now) ? config.aApprovalSha256 : null, aEligibilityUnknown,
      input: { judgment: input.judgment, judgmentBytes: input.judgmentBytes, rubricBytes: input.rubricBytes, evaluationDate: input.evaluationDate, runDate: input.runDate }, repositoryRoot });
  }
  return withLedgerWriter(ledgerRoot, async () => {
    if ((await readRecords(ledgerRoot, 'adoption')).some(row => row.value.key === key)) {
      await appendRecord(ledgerRoot, 'outbox-completed', { outboxKey, adoptionKey: key }); return key;
    }
    const intent = (await readRecords(ledgerRoot, 'adoption-intent')).filter(row => row.value.key === key)
      .sort((a, b) => Date.parse(a.value.requestedAt) - Date.parse(b.value.requestedAt) || Number(Boolean(a.value.aMeasurementApprovalSha256)) - Number(Boolean(b.value.aMeasurementApprovalSha256)) || a.hash.localeCompare(b.hash))[0]?.value;
    await appendRecord(ledgerRoot, 'adoption', { schema: 'imap.adoption/v1', key, adoptedAt: intent?.requestedAt ?? now, source: evidence,
      aMeasurementApprovalSha256: intent?.aMeasurementApprovalSha256 ?? null, aEligibilityUnknown: !intent || intent.aEligibilityUnknown === true,
      judgmentBytes: input.judgmentBytes, rubricBytes: input.rubricBytes });
    await appendRecord(ledgerRoot, 'outbox-completed', { outboxKey, adoptionKey: key });
    return key;
  });
}
export async function registerDiagnostics({ ledgerRoot, adoption, snapshot, now, asOfDate, config = {} }) {
  const { input } = snapshot;
  const coverageRecords = (await readRecords(ledgerRoot, 'coverage')).filter(row => row.value.adoptionSha256 === hashObject(adoption));
  const superseded = new Set(coverageRecords.map(row => row.value.supersedes).filter(Boolean));
  const previousCoverage = coverageRecords.find(row => !superseded.has(row.hash));
  if (previousCoverage && (!approvedRanking(config, now) || previousCoverage.value.coverage.some(row => row.family === 'A' && row.status === 'registered'))) return;
  if (adoption.source.bundleSha256 !== sha256(input.judgmentBytes)) return;
  const existing = await readRecords(ledgerRoot, 'prediction');
  const source = { bundleId: input.judgment.bundleId, bundleSha256: sha256(input.judgmentBytes), rubricSha256: sha256(input.rubricBytes),
    approvalSha256: adoption.source.approvalSha256, approvalDecidedAt: adoption.source.approvalDecidedAt,
    adoptionReceiptSha256: hashObject(adoption), lineageSha256: adoption.source.lineageSha256, measurementContextSha256: snapshot.inputSha256 };
  const aEligible = !adoption.aEligibilityUnknown && adoption.aMeasurementApprovalSha256 === config.aApprovalSha256 && Date.parse(adoption.adoptedAt) <= Date.parse(now)
    && prospectiveApproval(config, adoption.source, adoption.adoptedAt);
  const coverage = previousCoverage?.value.coverage.filter(row => row.family !== 'A') ?? [];
  for (const row of input.judgment.directions) {
    const claims = previousCoverage ? [] : [{ family: 'F', path: 'valuation', parameters: { valuationInputSha256: hashObject(valuationInput(row, input.rubric)), rubricVersion: input.rubric.version } },
      ...expirySubjects(row).map(item => ({ family: 'G', path: item.path, parameters: { subjectPath: item.path, validUntil: item.validUntil } }))];
    for (const claim of claims) {
      const { family, path, parameters } = claim;
      const subject = { directionId: row.id, code: row.representative.code, factor: path.startsWith('factors.') ? path.split('.')[1] : null };
      const rule = makeRule(family, parameters), purpose = 'calculation-check';
      const semantic = family === 'F' ? { valuation: row.valuation, factors: row.factors, catalyst: row.catalyst, rubric: source.rubricSha256 }
        : { path, value: parameters.validUntil, epsPeriod: path === 'valuation.eps' ? row.valuation.eps.periodEnd : null };
      const claimKey = hashObject([family, subject, purpose, rule.sha256, null, semantic]);
      // Diagnostics retain one semantic claim, with new adoption links and daily observations, never a new independent sample.
      let prediction = existing.find(item => item.value.claimKey === claimKey)?.value;
      if (!prediction) {
        const window = diagnosticWindow(asOfDate);
        prediction = { schema: 'imap.prediction/v1', id: hashObject([claimKey, window.baselineDate, window.targetDate, measurementApprovalSha256]),
          createdAt: now, registeredAt: now, source, measurementApprovalSha256, purpose, family, subject, window,
          dataSelector: { snapshotSchema: 'imap.assembled/v1', metric: family === 'F' ? 'thresholdIdentity' : 'expiryInclusive', benchmark: null, basis: 'exact-approved-input/v1' },
          rule, confidence: null, cohortKey: source.bundleSha256, independenceKey: hashObject([claimKey, window.baselineDate, window.targetDate]),
          backfill: 'none', evaluationRole: 'diagnostic', claimKey,
          clusterKey: hashObject([family, rule.sha256, null, 'exact-approved-input/v1', window.baselineDate, window.targetDate]) };
        validateSnapshot('prediction', prediction, 'unsupported_rule');
        await appendRecord(ledgerRoot, 'prediction', prediction); existing.push({ value: prediction });
      }
      await appendRecord(ledgerRoot, 'adoption-link', { schema: 'imap.adoption-link/v1', predictionId: prediction.id, adoptionSha256: hashObject(adoption), source });
      coverage.push({ directionId: row.id, field: path, family, status: 'registered', predictionId: prediction.id });
    }
    coverage.push({ directionId: row.id, field: 'scores.rank', family: 'A', status: !config.enableA ? 'disabled' : aEligible ? 'missing_contract' : 'not_prospective' });
    for (const family of previousCoverage ? [] : ['B', 'C', 'D', 'E']) coverage.push({ directionId: row.id, family, status: 'missing_contract', reason: 'missing_metric', field: { B: 'factors', C: 'catalyst', D: 'valuation.eps/bvps', E: 'valuation.multiple/pb' }[family] });
  }
  let ranking = [];
  if (aEligible) {
    try { ranking = await registerRanking({ ledgerRoot, adoption, snapshot, source, now, asOfDate, config, existing }); }
    catch (error) {
      if (error.code !== 'G-CAL-01' && error.message !== 'calendar_unavailable') throw error;
      ranking = input.judgment.directions.map(row => ({ directionId: row.id, family: 'A', field: 'scores.rank', status: 'missing_contract', reason: 'calendar_unavailable' }));
    }
  }
  for (const registered of ranking) {
    const index = coverage.findIndex(row => row.family === 'A' && row.directionId === registered.directionId);
    coverage[index] = registered;
  }
  await appendRecord(ledgerRoot, 'coverage', { schema: 'imap.coverage/v1', adoptionSha256: hashObject(adoption), supersedes: previousCoverage?.hash ?? null, coverage });
}
