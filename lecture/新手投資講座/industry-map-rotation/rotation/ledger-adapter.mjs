// Synthetic U7 consumer only. No live entry, migration, shared event root or scheduler.
import { mkdtemp, rm, readFile, mkdir, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { canonicalJson, canonicalSha256, sha256, ledgerHeader, eligiblePublication, validateLedgerEvent, checkLedgerFile } from './ledger-contracts.mjs';
import { need, same, sameRef, verifyReceipt, isTimestamp } from './state.mjs';
import { readRef } from './contracts.mjs';
import { readCurrent, preparePublication } from './publish.mjs';
import { ingestMarket, parseOfficialCloses } from '../../industry-map/pipeline/market-ingest.mjs';
import { calculateDirections } from '../../industry-map/pipeline/assemble.mjs';
import { validateSnapshot } from '../../industry-map/lib/snapshot-validation.mjs';
import { registerDiagnostics } from '../../industry-map/ledger/registration.mjs';
import { reconcilePrediction, latestSnapshotFor } from '../../industry-map/ledger/daily.mjs';
import { appendRecord, readRecords, withLedgerWriter } from '../../industry-map/ledger/store.mjs';
import { noSymlinks } from '../../industry-map/ledger/intake-files.mjs';
import { hashObject as legacyHash } from '../../industry-map/ledger/accepted-snapshot.mjs';
import { dateValue } from '../../industry-map/lib/core-data.mjs';

const businessDay = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

async function append(root, kind, value) {
  validateLedgerEvent(kind, value);
  const bytes = canonicalJson(value), hash = sha256(bytes), dir = join(root, kind), path = join(dir, hash + '.json');
  await noSymlinks(path); await mkdir(dir, { recursive: true });
  try { await writeFile(path, bytes, { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST' || await readFile(path, 'utf8') !== bytes) throw error; }
  return hash;
}

/** Reopen the U5 current generation and rebuild its U4 admission from original raw. */
export async function acceptedRotationSnapshot({ publicationRoot, admissionRequest, now }) {
  const current = eligiblePublication(await readCurrent({ root: publicationRoot, purpose: 'synthetic-test' }));
  const rebuilt = preparePublication({ admissionRequest, expectedCurrent: current.record.expectedCurrent,
    priorPointer: current.record.priorPointer, committedEvents: current.priorEvents,
    lastCompleteCommitId: current.manifest.lastCompleteCommitId, cutoffAt: current.manifest.cutoffAt });
  need(same(rebuilt.pointer, current.pointer), 'ROTATION_LEDGER_ADOPTION', 'current publication differs from rebuilt admission');
  const { artifacts: a, manifest: m } = current, e = admissionRequest.engineOptions;
  need(Date.parse(now) >= Date.parse(m.cutoffAt)
    && businessDay(now) === m.evaluationDate,
    'ROTATION_LEDGER_TIME', 'only same-day receipt, no backfill');
  const root = await mkdtemp(join(tmpdir(), 'imap-U7-TEST-replay-'));
  let market;
  try {
    const sources = new Map(e.market.value.sources.map(s => [s.url, readRef(s.rawRef, { root: admissionRequest.root })]));
    const official = {}, profiles = [], officialHashes = {};
    for (const exchange of ['TWSE', 'TPEx']) {
      const registry = e.market.value.sources.find(s => s.url.endsWith(exchange === 'TWSE' ? '/t187ap03_L' : '/mopsfin_t187ap03_O'));
      const closes = e.market.value.sources.find(s => s.url.includes(exchange === 'TWSE' ? '/MI_INDEX?' : '/dailyQuotes?'));
      official[exchange] = parseOfficialCloses(JSON.parse(sources.get(closes.url)), exchange, m.evaluationDate);
      officialHashes['official-' + exchange] = closes.rawSha256; officialHashes['universe-' + exchange] = registry.rawSha256;
      for (const row of JSON.parse(sources.get(registry.url))) profiles.push({ code: String(row['公司代號'] ?? row.SecuritiesCompanyCode),
        name: row['公司簡稱'] ?? row.CompanyAbbreviation, market: exchange,
        // U1's minimum registry has no industry. Empty metadata never participates in A/F/G.
        industryCode: String(row['產業別'] ?? row.SecuritiesIndustryCode ?? ''), industry: String(row['產業別'] ?? row.SecuritiesIndustryCode ?? '') });
    }
    // The frozen market reader consumes retained whole-market raw, not only current representatives.
    // Every fetch is an in-memory lookup. This constant is a synthetic sentinel, never a credential.
    market = (await ingestMarket({ tradeDate: m.evaluationDate, calendar: e.calendar.value,
      representativeCodes: a.judgment.directions.map(d => d.representative.code), root,
      officialInputs: { official, profiles, resolvedEvents: [], rawSha256: officialHashes },
      token: 'TEST-SYNTHETIC', fetchImpl: async url => {
        need(sources.has(String(url)), 'ROTATION_LEDGER_RAW', 'offline source missing');
        return new Response(sources.get(String(url)), { headers: { 'content-type': 'application/json' } });
      } })).snapshot;
  } finally { await rm(root, { recursive: true, force: true }); }
  const f = e.filings.value;
  const filings = { schema: 'imap.filings/v1', observedOn: f.observedOn, status: 'complete',
    sources: f.sources.map(s => ({ url: s.url, rawSha256: s.rawRef.sha256 })),
    stocks: a.judgment.directions.map(d => {
      const row = f.candidates.find(c => c.code === d.representative.code), proof = row?.evidence?.[0];
      need(row?.status === 'available' && row.carry === null && row.evidence.length === 1,
        'ROTATION_LEDGER_INCOMPLETE', 'representative filing unavailable');
      return { code: row.code, market: row.market, periodEnd: proof.periodEnd,
        source: { url: proof.url, rawSha256: proof.rawSha256 } };
    }) };
  const judgmentBytes = canonicalJson(a.judgment), rubricBytes = canonicalJson(a.rubric);
  const assembled = { schema: 'imap.assembled/v1', marketTradeDate: m.evaluationDate, evaluationDate: m.evaluationDate,
    judgment: { bundleId: a.judgment.bundleId, sha256: sha256(judgmentBytes), approvedAt: m.evaluationDate },
    rubric: { version: a.rubric.version, sha256: sha256(rubricBytes) }, baseline: null,
    coverage: { directions: 20, repriced: 20, notRepriced: [] },
    directions: calculateDirections({ judgment: a.judgment, rubric: a.rubric, market, filings, evaluationDate: m.evaluationDate }) };
  for (const [kind, v] of Object.entries({ market, filings, assembled })) validateSnapshot(kind, v, 'ROTATION_LEDGER_SCHEMA');
  const input = { judgment: a.judgment, judgmentBytes, rubric: a.rubric, rubricBytes, market, filings,
    calendar: e.calendar.value, evaluationDate: m.evaluationDate, runDate: m.evaluationDate, releaseId: current.pointer.commitId };
  const rawHashes = [...new Set([...Object.values(market.source.rawSha256), ...filings.sources.map(s => s.rawSha256)])].sort();
  const rawFiles = await Promise.all(rawHashes.map(async hash => {
    const raw = gunzipSync(await readFile(join(admissionRequest.root, 'raw', hash + '.json.gz')));
    need(sha256(raw) === hash, 'ROTATION_LEDGER_RAW', 'retained raw drift');
    return { sha256: hash, base64: raw.toString('base64') };
  }));
  const receipt = { status: 'TEST_ROTATION_COMMITTED', date: m.evaluationDate, commitId: current.pointer.commitId };
  const snapshot = { input, inputSha256: canonicalSha256(input), assembled, assembledSha256: canonicalSha256(assembled),
    manifestSha256: canonicalSha256(m), rawHashes, receipt, receiptSha256: canonicalSha256(receipt), observedAt: now };
  return { ...ledgerHeader('rotation-snapshot'), commitId: current.pointer.commitId,
    policySha256: admissionRequest.policy.sha256, poolSha256: e.pool.sha256, snapshot,
    publication: { pointer: current.pointer, record: current.record, manifest: current.manifest, artifacts: a }, rawFiles };
}

/** Closing an older date uses only already accepted, hash-verified observations. */
async function retainedSnapshots(root, legacy) {
  const dir = join(root, 'rotation-snapshot'); await noSymlinks(dir);
  let names;
  try { names = await readdir(dir); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  need(names?.length > 0, 'ROTATION_LEDGER_TIME', 'late calls cannot create a registration or first observation');
  const snapshots = await readRecords(legacy, 'snapshot'), accepted = new Set();
  for (const name of names.sort()) {
    const path = join(dir, name); await noSymlinks(path);
    const evidence = checkLedgerFile('rotation-snapshot/' + name, await readFile(path)).value;
    const hash = legacyHash(evidence.snapshot);
    need(snapshots.some(r => r.hash === hash), 'ROTATION_LEDGER_LINK', 'retained observation missing');
    accepted.add(hash);
  }
  return snapshots.filter(r => accepted.has(r.hash));
}

async function settlePredictions({ legacy, snapshots, asOfDate, now, predictions }) {
  predictions ??= await readRecords(legacy, 'prediction');
  const prior = await readRecords(legacy, 'reconciliation'), daily = latestSnapshotFor(snapshots, asOfDate);
  for (const { value: prediction } of predictions) {
    const original = snapshots.find(r => r.value.inputSha256 === prediction.source.measurementContextSha256)?.value;
    const target = prediction.family === 'A' ? latestSnapshotFor(snapshots, prediction.window.targetDate) : daily;
    const baseline = latestSnapshotFor(snapshots, prediction.window.baselineDate);
    const result = await reconcilePrediction({ prediction, original, snapshot: target, baseline, asOfDate, now,
      receipt: target?.receipt ?? daily?.receipt ?? { status: 'TEST_NO_SNAPSHOT', date: asOfDate }, prior });
    const hash = await appendRecord(legacy, 'reconciliation', result);
    if (!prior.some(r => r.hash === hash)) prior.push({ hash, value: result });
  }
  return { predictions: predictions.length, asOfDate };
}

export async function runRotationLedger(options) {
  // The missing-policy path must not inspect roots, inputs, configuration or callbacks.
  if (options.policy === null || options.policy === undefined) return { status: 'disabled', events: 0 };
  const { policy, purpose, publicationRoot, admissionRequest, now, config = {} } = options;
  const p = verifyReceipt(policy, 'policy');
  need(purpose === 'synthetic-test' && p.status === 'pending' && p.ownerRuling === null
    && p.provenance === 'TEST/SYNTHETIC' && sameRef(policy.ref, admissionRequest?.policy?.ref),
  'ROTATION_LEDGER_CLOSED', 'production stays closed pending R1/R9/OPS-11');
  need(isTimestamp(now), 'ROTATION_LEDGER_TIME', 'explicit valid receipt time required');
  const today = businessDay(now), asOfDate = options.asOfDate ?? admissionRequest.engineOptions.date;
  dateValue(asOfDate);
  need(asOfDate <= today, 'ROTATION_LEDGER_TIME', 'future settlement date refused');
  const root = join(publicationRoot, 'rotation-ledger'), legacy = join(root, 'legacy');
  await noSymlinks(root);
  if (asOfDate !== today || admissionRequest.engineOptions.date !== today) {
    // Validate the isolated U5 root, but do not consume its current full/partial as a new observation.
    await readCurrent({ root: publicationRoot, purpose });
    const retained = await retainedSnapshots(root, legacy); // Fail before creating even a writer for an unseen date.
    return withLedgerWriter(root, async () => {
      const snapshots = await retainedSnapshots(root, legacy);
      need(same(retained.map(r => r.hash), snapshots.map(r => r.hash)), 'ROTATION_LEDGER_LINK', 'retained sources changed');
      return { status: 'TEST_RECONCILED', ledgerRoot: root, ...await settlePredictions({ legacy, snapshots, asOfDate, now }) };
    });
  }
  const evidence = await acceptedRotationSnapshot({ publicationRoot, admissionRequest, now });
  return withLedgerWriter(root, async () => {
    // Reuse the first receipt time for identical source bytes.
    const snapshots = await readRecords(legacy, 'snapshot');
    const snapshot = snapshots.find(r => r.value.inputSha256 === evidence.snapshot.inputSha256)?.value ?? evidence.snapshot;
    evidence.snapshot = snapshot;
    const snapshotSha256 = await append(root, 'rotation-snapshot', evidence);
    const hash = await appendRecord(legacy, 'snapshot', snapshot);
    if (!snapshots.some(r => r.hash === hash)) snapshots.push({ hash, value: snapshot });
    const a = evidence.publication.artifacts, decidedAt = evidence.publication.manifest.cutoffAt;
    const adoption = { schema: 'imap.adoption/v1', key: canonicalSha256(a['adoption-intent']), adoptedAt: decidedAt,
      source: { bundleSha256: sha256(snapshot.input.judgmentBytes), approvalSha256: admissionRequest.delegation.sha256,
        approvalDecidedAt: decidedAt, approvalBytes: admissionRequest.delegation.bytes, lineageSha256: [] },
      judgmentBytes: snapshot.input.judgmentBytes, rubricBytes: snapshot.input.rubricBytes,
      aMeasurementApprovalSha256: config.aApprovalSha256 ?? null, aEligibilityUnknown: false };
    await appendRecord(legacy, 'adoption', adoption);
    await registerDiagnostics({ ledgerRoot: legacy, adoption, snapshot, now, asOfDate: snapshot.input.evaluationDate, config });
    const predictions = await readRecords(legacy, 'prediction');
    const linked = new Set((await readRecords(legacy, 'adoption-link')).filter(l => l.value.adoptionSha256 === legacyHash(adoption)).map(l => l.value.predictionId));
    for (const row of predictions) {
      const prediction = row.value;
      if (linked.has(prediction.id)) {
        const selection = a.selection.directions.find(d => d.directionId === prediction.subject.directionId);
        const transition = a.transitions.find(d => d.directionId === prediction.subject.directionId);
        await append(root, 'rotation-link', { ...ledgerHeader('rotation-link'), predictionId: prediction.id,
          predictionSha256: row.hash, snapshotSha256, commitId: evidence.commitId, policySha256: policy.sha256,
          poolSha256: evidence.poolSha256, selectionSha256: canonicalSha256(a.selection), adoptionSha256: canonicalSha256(a['adoption-intent']),
          directionId: prediction.subject.directionId, mode: selection.pin.status === 'active' ? 'pin' : transition.route });
      }
    }
    return { status: 'TEST_REGISTERED', ledgerRoot: root, snapshotSha256,
      ...await settlePredictions({ legacy, snapshots, asOfDate, now, predictions }) };
  });
}
