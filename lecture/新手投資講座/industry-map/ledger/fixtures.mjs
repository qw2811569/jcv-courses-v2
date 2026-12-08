// Synthetic offline data only. Never admitted as formal/live evidence.
import { mkdtemp, mkdir, writeFile, rm, copyFile, cp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { coreFixture } from '../test/core-fixtures.mjs';
import { calculateDirections } from '../pipeline/assemble.mjs';
import { canonicalJson, sha256 } from '../lib/core-data.mjs';
import { hashObject } from './accepted-snapshot.mjs';
import { captureAdoption } from './registration.mjs';

export async function ledgerFixture({ date = '2026-10-12', approvalDate, config } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'jc44-')); const ledgerRoot = join(root, 'ledger');
  const input = coreFixture(date); input.scope = 'full'; input.releaseId = date.replaceAll('-', '') + '-1930-abcdef12';
  if (approvalDate) {
    const repositoryRoot = join(root, 'repository');
    await cp(input.root, repositoryRoot, { recursive: true }); input.root = repositoryRoot;
    const path = join(repositoryRoot, 'lecture/新手投資講座/industry-map/research/approvals/2026-10-09-a.json');
    const approval = JSON.parse(await readFile(path, 'utf8')); approval.decidedAt = approvalDate;
    await writeFile(path, canonicalJson(approval));
  }
  await mkdir(join(input.root, 'lecture/新手投資講座/industry-map/test/fixtures'), { recursive: true });
  await copyFile(new URL('../test/fixtures/legacy-929-assembled-input.json', import.meta.url), join(input.root, 'lecture/新手投資講座/industry-map/test/fixtures/legacy-929-assembled-input.json'));
  input.market.source.provider = 'FinMind';
  const raw = canonicalJson({ synthetic: true, source: 'offline fixture only' }), rawHash = sha256(raw);
  input.market.source.rawSha256 = { fixture: rawHash };
  input.filings.sources = [...new Set(input.filings.stocks.map(row => row.source.url))].map(url => ({ url, rawSha256: rawHash }));
  input.filings.stocks.forEach(row => { row.source.rawSha256 = rawHash; });
  const assembled = { schema: 'imap.assembled/v1', marketTradeDate: input.evaluationDate, evaluationDate: input.evaluationDate,
    judgment: { bundleId: input.judgment.bundleId, sha256: sha256(input.judgmentBytes), approvedAt: approvalDate ?? '2026-10-09' },
    rubric: { version: input.rubric.version, sha256: sha256(input.rubricBytes) }, baseline: null,
    coverage: { directions: 20, repriced: 20, notRepriced: [] }, directions: calculateDirections(input) };
  input.assembled = assembled;
  const receipt = { status: 'LOCAL_PUBLISHED', scope: 'full', releaseId: input.releaseId, date: input.evaluationDate, runDate: input.runDate, historicalReplay: false };
  const manifest = { schema: 'imap.internal-release/v1', releaseId: input.releaseId, scope: 'full', marketTradeDate: input.evaluationDate,
    gates: ['G-DATA-01', 'G-DATA-02', 'G-DATA-03', 'G-DATA-04', 'G-DATA-05', 'G-ENG-02', 'G-DET-01'],
    inputs: { judgmentSha256: sha256(input.judgmentBytes), rubricSha256: sha256(input.rubricBytes), marketSha256: hashObject(input.market), filingsSha256: hashObject(input.filings), calendarSha256: hashObject(input.calendar) } };
  for (const dir of ['raw', 'runs', 'manifests', 'calculations/' + input.releaseId]) await mkdir(join(root, dir), { recursive: true });
  await writeFile(join(root, 'raw', rawHash + '.json.gz'), gzipSync(raw));
  const save = async () => {
    manifest.inputs.marketSha256 = hashObject(input.market); manifest.inputs.filingsSha256 = hashObject(input.filings);
    await writeFile(join(root, 'calculations', input.releaseId, 'inputs.json'), canonicalJson(input));
    await writeFile(join(root, 'calculations', input.releaseId, 'assembled.json'), canonicalJson(input.assembled));
    await writeFile(join(root, 'manifests', input.releaseId + '.json'), canonicalJson(manifest));
    await writeFile(join(root, 'runs/latest.json'), canonicalJson(receipt));
  };
  await save();
  const now = date + 'T23:59:59+08:00';
  await captureAdoption({ root, ledgerRoot, input, repositoryRoot: input.root, now, config });
  return { root, ledgerRoot, input, receipt, manifest, now, asOfDate: input.evaluationDate, save, clean: () => rm(root, { recursive: true, force: true }) };
}
