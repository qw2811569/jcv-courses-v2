#!/usr/bin/env node
// Offline operator helper. Only the explicit output and its two receipts are written.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';

const domain = 'lecture/新手投資講座/industry-map';
const ownRoot = fs.realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const representatives = [
  { code: '6781', category: 'first-listed', name: 'AES-KY' },
  { code: '2327', category: 'general', name: '國巨' },
  { code: '2883', category: 'financial-holding', name: '凱基金' },
];
const within = (root, path) => { const rel = relative(root, path); return rel === '' || (rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel)); };
const taipeiDay = value => new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 10);
const json = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const fail = message => { throw Error(message); };

async function runtime(programRoot) {
  if (fs.realpathSync(programRoot) !== ownRoot) fail('--program-root must match the release containing this tool');
  const load = path => import(pathToFileURL(join(ownRoot, domain, path)).href);
  const [core, policy, filings, validation, raw] = await Promise.all([
    load('lib/core-data.mjs'), load('pipeline/filing-carry-policy.mjs'),
    load('pipeline/filings.mjs'), load('lib/snapshot-validation.mjs'), load('pipeline/raw-store.mjs'),
  ]);
  return { ...core, ...policy, ...filings, ...validation, ...raw };
}

/** Calendar input is operator-supplied evidence, never fetched by this tool. */
export function officeCalendar(options, api) {
  let calendar, evidence = null;
  if (options.calendarFile) {
    if (options.calendarFrom || options.calendarThrough || options.calendarHolidays !== undefined) fail('choose calendar-file OR from/through/holidays');
    const bytes = fs.readFileSync(options.calendarFile);
    const document = JSON.parse(bytes), days = Array.isArray(document) ? document : document.days;
    if (!Array.isArray(days) || !days.length) fail('calendar-file requires a daily array or { days: [...] }');
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const chinese = ['日', '一', '二', '三', '四', '五', '六'];
    const holidays = [];
    for (let i = 0; i < days.length; i++) {
      const row = days[i]; api.dateValue(row.date);
      if (i && row.date !== api.offsetDate(days[i - 1].date, 1)) fail('calendar daily coverage missing, duplicated or unordered: ' + row.date);
      const day = new Date(row.date + 'T00:00:00Z').getUTCDay();
      const weekday = String(row.weekday);
      if (![String(day), ...(day === 0 ? ['7'] : []), names[day], ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day],
        chinese[day], '星期' + chinese[day], '週' + chinese[day]].includes(weekday)) fail('calendar weekday mismatch: ' + row.date);
      if (typeof row.isOfficeDay !== 'boolean' || typeof row.isMakeupWorkday !== 'boolean'
        || !(typeof row.reason === 'string' && row.reason.trim() || row.isOfficeDay && row.reason === null)
        || (row.isMakeupWorkday && (!row.isOfficeDay || ![0, 6].includes(day)))) fail('calendar daily fields invalid: ' + row.date);
      // Article 48: even a make-up Saturday is never the statutory last day.
      if (!row.isOfficeDay && ![0, 6].includes(day)) holidays.push(row.date);
    }
    calendar = { from: days[0].date, through: days.at(-1).date, holidays };
    if (!Array.isArray(document) && ((document.timezone !== undefined && document.timezone !== 'Asia/Taipei')
      || (document.schemaVersion !== undefined && document.schemaVersion !== 1)
      || (document.startDate !== undefined && document.startDate !== calendar.from)
      || (document.endDate !== undefined && document.endDate !== calendar.through))) fail('calendar header differs from daily coverage/timezone/version');
    evidence = { path: fs.realpathSync(options.calendarFile), sha256: api.sha256(bytes), days: days.length,
      provenance: Array.isArray(document) ? null : (document.source ?? document.sources ?? document.provenance ?? null),
      crossCheck: Array.isArray(document) ? null : (document.crossCheck ?? null) };
  } else {
    calendar = { from: options.calendarFrom, through: options.calendarThrough,
      holidays: (options.calendarHolidays ?? '').split(',').filter(Boolean) };
  }
  api.dateValue(calendar.from); api.dateValue(calendar.through);
  calendar.holidays.forEach(date => { api.dateValue(date); if (date < calendar.from || date > calendar.through) fail('calendar holiday outside coverage'); });
  if (new Set(calendar.holidays).size !== calendar.holidays.length) fail('duplicate calendar holidays');
  if (calendar.from > '2026-11-14' || calendar.through < '2026-12-03') fail('calendar coverage must include 2026-11-14 through 2026-12-03');
  return { calendar, evidence };
}

function findPrior(root, api) {
  const examined = [];
  for (const name of fs.readdirSync(join(root, 'runs/attempts')).sort()) {
    if (!/^[a-f0-9-]{36}-finish\.json$/.test(name)) continue;
    const path = 'runs/attempts/' + name, bytes = fs.readFileSync(join(root, path));
    let finish;
    try { finish = JSON.parse(bytes); } catch { fail('invalid finish JSON: ' + path); }
    const r = finish.report;
    const eligible = finish.schema === 'imap.attempt/v1' && finish.state === 'finished'
      && r?.status === 'LOCAL_PUBLISHED' && r.scope === 'full' && r.historicalReplay === false
      && r.gates?.includes('G-PUB-01') && Array.isArray(r.filingsFetches) && r.filingsFetches.length > 0;
    examined.push({ path, eligible, releaseId: r?.releaseId ?? null, status: r?.status ?? null,
      finishedAt: finish.finishedAt ?? null, reason: eligible ? 'full, non-replay, LOCAL_PUBLISHED, G-PUB-01, filingsFetches' : 'not a full published non-replay filing origin' });
  }
  const candidates = examined.filter(row => row.eligible);
  for (const row of candidates) if (!Number.isFinite(Date.parse(row.finishedAt)) || !/^\d{8}-\d{4}-[a-f0-9]{8}$/.test(row.releaseId)) fail('invalid published receipt identity/time: ' + row.path);
  candidates.sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt) || b.path.localeCompare(a.path));
  if (!candidates.length) fail('prior unavailable: no full non-replay LOCAL_PUBLISHED receipt with filingsFetches');
  const selected = candidates[0];
  if (candidates[1]?.finishedAt === selected.finishedAt && candidates[1].releaseId !== selected.releaseId) fail('ambiguous latest published receipt');
  const paths = { receiptSha256: selected.path, inputSha256: 'calculations/' + selected.releaseId + '/inputs.json', manifestSha256: 'manifests/' + selected.releaseId + '.json' };
  const prior = { releaseId: selected.releaseId, receiptPath: selected.path };
  for (const [key, path] of Object.entries(paths)) prior[key] = api.sha256(fs.readFileSync(join(root, path)));
  return { prior, examined, selected };
}

function latestFilings(root, observedOn, api) {
  const latest = new Map();
  for (const name of fs.readdirSync(join(root, 'indices')).sort()) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const bytes = fs.readFileSync(join(root, 'indices', name));
    const index = JSON.parse(bytes);
    if (!api.FILINGS_SOURCES.some(row => row.url === index.url)) continue;
    if (api.sha256(bytes) + '.json' !== name || index.schema !== 'imap.raw-index/v1'
      || !Number.isFinite(Date.parse(index.fetchedAt))) fail('filing fetch index invalid: ' + name);
    const saved = latest.get(index.url);
    if (!saved || Date.parse(index.fetchedAt) > Date.parse(saved.fetchedAt)) latest.set(index.url, { ...index, indexPath: 'indices/' + name, indexSha256: api.sha256(bytes) });
    else if (Date.parse(index.fetchedAt) === Date.parse(saved.fetchedAt) && index.sha256 !== saved.sha256) fail('ambiguous latest filing fetch: ' + index.url);
  }
  const indices = api.FILINGS_SOURCES.map(source => latest.get(source.url) ?? fail('latest filing fetch missing: ' + source.url));
  if (new Set(indices.map(index => taipeiDay(index.fetchedAt))).size !== 1) fail('latest filing fetches are from different Taipei dates');
  const responses = indices.map(index => {
    if (taipeiDay(index.fetchedAt) > observedOn) fail('latest filing fetch is in the future: ' + index.indexPath);
    const raw = api.readStoredReceiptBytes({ root, url: index.url, rawSha256: index.sha256, fetchedAt: index.fetchedAt });
    if (!raw) fail('latest filing raw/index hash or byte count mismatch: ' + index.indexPath);
    return { url: index.url, rawSha256: index.sha256, fetchedAt: index.fetchedAt, data: JSON.parse(raw) };
  });
  return { indices, responses };
}

/** Synchronous, reversible read overlay. The production loader sees the candidate
 * bytes only at its fixed policy path. No policy directory or scratch tree exists.
 * Keep this helper in the operator CLI process, never import it in the producer. */
function withCandidate(root, bytes, action) {
  const original = fs.readFileSync, policyPath = join(root, 'policies/filing-season-carry-forward.json');
  let lastRead = null, readFailure = null;
  fs.readFileSync = function(path, options) {
    const full = path instanceof URL ? fileURLToPath(path) : typeof path === 'string' ? resolve(path) : null;
    lastRead = full;
    if (full === policyPath) return typeof options === 'string' || options?.encoding ? bytes.toString(typeof options === 'string' ? options : options.encoding) : Buffer.from(bytes);
    try { return original.apply(this, arguments); }
    catch (error) { readFailure = `${error.code ?? error.message}: ${full}`; throw error; }
  };
  syncBuiltinESMExports();
  try { return action(() => readFailure ?? ('production loader rejected evidence after reading ' + lastRead)); }
  finally { fs.readFileSync = original; syncBuiltinESMExports(); }
}

export async function verifyCandidate({ dataRoot, programRoot, policy, observedOn, responses }) {
  const api = await runtime(programRoot), root = fs.realpathSync(dataRoot);
  api.dateValue(observedOn);
  const activePointer = fs.readlinkSync(join(root, 'site/current'));
  if (!/^releases\/[0-9]{8}-[0-9]{4}-[a-f0-9]{8}$/.test(activePointer)) fail('site/current pointer invalid');
  const active = json(join(root, 'calculations', activePointer.slice(9), 'inputs.json'));
  const run = json(join(root, 'runs/input-manifest.json'));
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,32}$/.test(run.judgmentBundleId)) fail('current judgment bundle id unavailable');
  const judgment = json(join(ownRoot, domain, 'research/judgment', run.judgmentBundleId + '.json'));
  if (judgment.bundleId !== run.judgmentBundleId || (active.judgment && active.judgment.bundleId !== judgment.bundleId)) fail('active/run judgment differs; operator must reconcile before signing');
  const reasons = [];
  try { api.validateSnapshot('filing-carry-policy', policy, 'G-DATA-03'); }
  catch (error) { reasons.push(error.message); }
  const expected = { judgmentSha256: api.sha256(api.canonicalJson(judgment)), ...api.filingPolicyBindings(), decisionSha256: api.sha256(api.canonicalJson(policy.decision)) };
  for (const [key, value] of Object.entries(expected)) if (policy[key] !== value) reasons.push(key + ' mismatch');
  for (const [key, path] of Object.entries({ receiptSha256: policy.decision.prior.receiptPath,
    inputSha256: 'calculations/' + policy.decision.prior.releaseId + '/inputs.json', manifestSha256: 'manifests/' + policy.decision.prior.releaseId + '.json' })) {
    if (api.sha256(fs.readFileSync(join(root, path))) !== policy.decision.prior[key]) reasons.push('prior.' + key + ' mismatch');
  }
  if (policy.status !== 'approved' || policy.role !== 'owner') reasons.push('owner approval unavailable');
  if (!policy.ownerRuling.trim() || !policy.ownerWords.trim()) reasons.push('owner ruling or words blank');
  if (observedOn < policy.validFrom || observedOn > policy.validUntil) reasons.push('observedOn outside policy validity');
  if (Date.parse(policy.decidedAt) > Date.now() || taipeiDay(policy.decidedAt) > observedOn || taipeiDay(policy.decidedAt) > policy.validFrom) reasons.push('decision time is future or later than validFrom/observedOn');
  // Diagnostic only: the actual acceptance result below always comes from the
  // production loader. These messages explain common opaque null rejections.
  const prior = policy.decision.prior;
  const finish = json(join(root, prior.receiptPath)), input = json(join(root, 'calculations', prior.releaseId, 'inputs.json'));
  const manifest = json(join(root, 'manifests', prior.releaseId + '.json'));
  if (finish.schema !== 'imap.attempt/v1' || finish.state !== 'finished' || finish.report?.status !== 'LOCAL_PUBLISHED'
    || finish.report.scope !== 'full' || finish.report.historicalReplay !== false || !finish.report.gates?.includes('G-PUB-01')) reasons.push('prior finish is not a full non-replay LOCAL_PUBLISHED G-PUB-01 receipt');
  if (input.releaseId !== prior.releaseId || manifest.releaseId !== prior.releaseId || finish.report.releaseId !== prior.releaseId) reasons.push('prior releaseId mismatch');
  if (input.scope !== 'full' || manifest.schema !== 'imap.internal-release/v1' || manifest.scope !== 'full'
    || !['G-DATA-01', 'G-DATA-03', 'G-ENG-02', 'G-DET-01'].every(gate => manifest.gates?.includes(gate))) reasons.push('prior input/manifest scope, schema or gates invalid');
  if (input.runDate !== finish.report.runDate || input.evaluationDate !== finish.report.date || manifest.marketTradeDate !== finish.report.date
    || input.filings.observedOn !== input.runDate || input.runDate >= observedOn) reasons.push('prior dates do not match publication or precede observedOn');
  if (manifest.inputs.filingsSha256 !== api.sha256(api.canonicalJson(input.filings))) reasons.push('prior manifest filingsSha256 mismatch');
  if (input.filings.stocks.some(row => row.carryForward)) reasons.push('prior already contains carryForward; cannot create a rolling origin');
  if (active.releaseId !== activePointer.slice(9) || active.runDate > observedOn) reasons.push('active releaseId/date invalid');
  return withCandidate(root, Buffer.from(api.canonicalJson(policy)), diagnostic => {
    const context = api.filingCarryContext({ root, judgment, observedOn, reparse: api.filingsFromResponses });
    if (!context && !reasons.length) reasons.push(diagnostic());
    let snapshot = null;
    try { snapshot = api.filingsFromResponses({ root, judgment, observedOn, responses }).snapshot; }
    catch (error) { reasons.push(error.message + (error.affectedStockCodes ? ' ' + error.affectedStockCodes.join(',') : '')); }
    const stocks = representatives.map(({ code, name, category }) => {
      const carried = api.carriedFiling(context, code, observedOn);
      const row = snapshot?.stocks.find(row => row.code === code);
      const dates = api.carryDeadline(policy.decision, category);
      return { code, name, ...dates, carried: !!row?.carryForward, carryEligible: !!carried, period: row?.period ?? carried?.period ?? null,
        reason: row?.carryForward ? 'official dataset has no new-quarter row; prior quarter carried'
          : row ? 'official dataset already contains a row; no carry needed'
            : !context ? 'policy rejected; see reasons' : observedOn > dates.carryUntil ? 'carry deadline expired'
              : carried ? 'carry eligible, but full filings dry-run stopped on another stock' : 'prior/active filing origin cannot be carried' };
    });
    return { policyAccepted: !!context, filingsAccepted: !!snapshot, observedOn, activeReleaseId: activePointer.slice(9), stocks, reasons };
  });
}

function outputPaths(out, root) {
  const parent = fs.realpathSync(dirname(resolve(out))), path = join(parent, resolve(out).split('/').at(-1));
  if (within(root, path) || within(ownRoot, path)) fail('--out must be outside data-root/program-root, never policies/');
  const policies = join(root, 'policies');
  if (fs.existsSync(policies) && within(fs.realpathSync(policies), path)) fail('--out cannot point into policies/');
  const paths = [path, path + '.receipt.json', path + '.summary.md'];
  for (const target of paths) { try { fs.lstatSync(target); fail('output already exists: ' + target); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
  return paths;
}

export async function assemblePolicy(options) {
  const root = fs.realpathSync(options.dataRoot), api = await runtime(options.programRoot);
  const paths = outputPaths(options.out, root);
  if (Number(options.graceDays) !== 3) fail('JC-62 owner ruling authorizes grace-days=3 only');
  if (!options.ownerWords?.trim() || !options.ownerRuling?.trim() || !Number.isFinite(Date.parse(options.decidedAt))) fail('owner words/ruling/decided-at required');
  const observedOn = options.observedOn ?? taipeiDay(new Date().toISOString()); api.dateValue(observedOn);
  const { calendar, evidence } = officeCalendar(options, api);
  const origin = findPrior(root, api);
  const decision = { targetPeriodEnd: '2026-09-30', graceDays: 3, calendar,
    representatives: representatives.map(({ code, category }) => ({ code, category })), prior: origin.prior };
  const dates = representatives.map(row => api.carryDeadline(decision, row.category));
  const run = json(join(root, 'runs/input-manifest.json'));
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,32}$/.test(run.judgmentBundleId)) fail('current judgment bundle id unavailable');
  const judgment = json(join(ownRoot, domain, 'research/judgment', run.judgmentBundleId + '.json'));
  const policy = { schema: 'imap.filing-carry-policy/v1', status: 'approved', role: 'owner',
    ownerWords: options.ownerWords, ownerRuling: options.ownerRuling, decidedAt: options.decidedAt,
    validFrom: taipeiDay(options.decidedAt), validUntil: dates.map(row => row.carryUntil).sort().at(-1),
    judgmentSha256: api.sha256(api.canonicalJson(judgment)), ...api.filingPolicyBindings(), decision, decisionSha256: api.sha256(api.canonicalJson(decision)) };
  api.validateSnapshot('filing-carry-policy', policy, 'G-DATA-03');
  const latest = latestFilings(root, observedOn, api);
  const dryRun = await verifyCandidate({ dataRoot: root, programRoot: ownRoot, policy, observedOn, responses: latest.responses });
  const bytes = Buffer.from(api.canonicalJson(policy));
  const receipt = { schema: 'imap.filing-carry-assembly/v1', status: dryRun.policyAccepted && dryRun.filingsAccepted ? 'PASS' : 'REJECTED',
    createdAt: new Date().toISOString(), dataRoot: root, programRoot: ownRoot, policyPath: paths[0], policySha256: api.sha256(bytes),
    calendarFile: evidence, priorSelection: origin, latestFetches: latest.indices, dryRun,
    hashes: { judgmentSha256: policy.judgmentSha256, proposalSha256: policy.proposalSha256, implementationSha256: policy.implementationSha256,
      decisionSha256: policy.decisionSha256, ...origin.prior },
    notProven: ['Official calendar correctness requires operator review.', 'No policy installed; no schedule, full gates, site publication or production readback executed.'] };
  const summary = [
    `政策候選已組好；自我驗證結果：${receipt.status}，尚未放入正式政策位置。`,
    '本人不用動手；維運核對摘要與收據後，依上線說明操作。', '',
    `檢查日：${observedOn}；上次正式版：${origin.prior.releaseId}；現役版：${dryRun.activeReleaseId}。`,
    '只有官方資料集缺新季列才沿用；這不表示公司尚未公告。', '',
    '| 股票 | 實際期別 | 最後沿用日 | 本次沿用 | 原因 |', '| --- | --- | --- | --- | --- |',
    ...dryRun.stocks.map(row => `| ${row.code} ${row.name} | ${row.period ?? '無可採用期別'} | ${row.carryUntil} | ${row.carried ? '是' : '否'} | ${row.reason} |`), '',
    `地圖標示：${api.CARRY_LABEL}，另列實際季末與最後沿用日。`,
    '11/19 後一般／第一上市仍缺件會恢復 STOP；金控最多到 12/3。沿用不延長其他檢查效期。',
    ...dryRun.reasons.map(reason => '拒收原因：' + reason), '', '完整 SHA 清單：',
    '```json', JSON.stringify({ policySha256: receipt.policySha256, calendarFileSha256: evidence?.sha256 ?? null,
      ...receipt.hashes }, null, 2), '```',
    '最新各來源的原件 SHA、fetch index SHA／時間與完整選版依據見同名 .receipt.json。', '',
    'Not proven：未核官方日曆真偽，未部署、未執行排程、未證明其他 gate 通過或網站更新。', '',
  ].join('\n');
  for (const [path, content] of [[paths[0], bytes], [paths[1], JSON.stringify(receipt, null, 2) + '\n'], [paths[2], summary]]) fs.writeFileSync(path, content, { flag: 'wx', mode: 0o600 });
  return { policy, receipt, summary };
}

async function main() {
  const names = ['data-root', 'program-root', 'out', 'owner-words', 'decided-at', 'owner-ruling', 'grace-days', 'calendar-file',
    'calendar-from', 'calendar-through', 'calendar-holidays', 'from', 'through', 'holidays', 'observed-on'];
  const { values } = parseArgs({ options: Object.fromEntries([...names.map(name => [name, { type: 'string' }]), ['help', { type: 'boolean' }]]) });
  if (values.help) { process.stdout.write('Offline only: --data-root DIR --program-root RELEASE --out TEMP_FILE --owner-words TEXT --decided-at ISO_TIME --owner-ruling TEXT --grace-days 3\nCalendar: --calendar-file FILE (array or {days:[{date,weekday,isOfficeDay,reason,isMakeupWorkday}]}) OR --from DATE --through DATE --holidays DATE,DATE\nWrites TEMP_FILE, TEMP_FILE.receipt.json, TEMP_FILE.summary.md only. --observed-on is a labelled simulation; default is today in Taipei.\n'); return; }
  const options = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.replace(/-([a-z])/g, (_, char) => char.toUpperCase()), value]));
  options.calendarFrom ??= values.from; options.calendarThrough ??= values.through; options.calendarHolidays ??= values.holidays;
  for (const key of ['dataRoot', 'programRoot', 'out', 'ownerWords', 'ownerRuling', 'decidedAt', 'graceDays']) if (!options[key]) fail('missing --' + key.replace(/[A-Z]/g, char => '-' + char.toLowerCase()));
  const result = await assemblePolicy(options);
  process.stdout.write(result.summary);
  if (result.receipt.status !== 'PASS') process.exitCode = 1;
}
if (isMainModule(import.meta.url)) main().catch(error => { process.stderr.write('REJECTED: ' + error.message + '\n'); process.exitCode = 1; });
