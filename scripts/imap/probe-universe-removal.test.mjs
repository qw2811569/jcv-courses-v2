import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { canonicalJson, sha256 } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import {
  findOfficialMigration, verifyMigrationReceipt, TWSE_NEW_LISTING_URL, TWSE_DELISTING_URL, TPEX_DELISTING_URL,
  TWSE_PROFILE_URL, TPEX_PROFILE_URL,
} from '../../lecture/新手投資講座/industry-map/pipeline/market-migrations.mjs';
import { storeRaw } from '../../lecture/新手投資講座/industry-map/pipeline/raw-store.mjs';
import { resolveOfficialUniverseChanges } from '../../lecture/新手投資講座/industry-map/pipeline/official-universe.mjs';
import { stopDetail } from '../../lecture/新手投資講座/industry-map/pipeline/stop-detail.mjs';
import { probeUniverseRemoval } from './probe-universe-removal.mjs';

const stock = { code: '1589', name: 'TEST-KY', officialName: 'TEST 能源有限公司', market: 'TWSE' };
const baselineDate = '2026-11-13', tradeDate = '2026-11-19';
const attemptId = '00000000-0000-4000-8000-000000000091', releaseId = '20261119-1640-abcde123';
const startedAt = '2026-11-19T10:30:00.000Z', finishedAt = '2026-11-19T10:31:00.000Z';
const fetchedAt = '2026-11-19T10:30:10.000Z';
const tpex = TPEX_DELISTING_URL + '?date=2026&response=json';
const tpexFields = ['股票代號', '公司名稱', '終止上櫃日期'];
const tpexPage = tpex + '&paging-offset=10&paging-size=10&paging-table=0&paging-order=0&paging-dir=asc';
const other = { 公司代號: '9000', 公司簡稱: 'TEST other', 產業別: '01' };
const otcOther = { SecuritiesCompanyCode: '9001', CompanyAbbreviation: 'TEST other OTC', SecuritiesIndustryCode: '01' };
const officialRow = { Code: stock.code, Company: stock.officialName, DelistingDate: '1151118' };
const listing = { fields: ['公司代號', '公司簡稱', '股票上市買賣日期', '備註'], data: [] };
const tpexDocument = (data = [], totalCount = data.length) => ({ date: '2026', tables: [{ fields: tpexFields, data, totalCount }] });
const baseline = { schema: 'imap.market/v1', tradeDate: baselineDate, universe: { sha256: sha256(canonicalJson([stock])) }, stocks: [stock] };
const criteria = { ...stock, fromMarket: stock.market, kind: 'delisting', baselineDate, tradeDate };

async function tmp(t) {
  const root = await mkdtemp(join(tmpdir(), 'jc91-TEST-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function json(root, name, value) {
  const path = join(root, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, canonicalJson(value));
  return path;
}
async function raw(root, url, body, at = fetchedAt) {
  const sourceBytes = JSON.stringify(body);
  return { url, sourceBytes, fetchedAt: at, rawSha256: await storeRaw(sourceBytes, { root, url, fetchedAt: at }) };
}
async function tree(root) {
  const files = await readdir(root, { recursive: true, withFileTypes: true });
  return (await Promise.all(files.filter(row => row.isFile()).map(async row => {
    const path = join(row.parentPath, row.name);
    return [path, sha256(await readFile(path))];
  }))).sort();
}
async function stoppedAttempt(root, fullMarket = baseline) {
  const receipt = await json(root, 'runs/attempts/' + attemptId + '-finish.json', {
    schema: 'imap.attempt/v1', state: 'finished', attemptId, startedAt, finishedAt,
    report: { attemptId, scope: 'full', date: tradeDate, status: 'STOP', reasonCode: 'G-DATA-03', stopDetail: { code: 'C05' } },
  });
  await json(root, 'site/status.json', {
    schema: 'imap.status/v1', status: 'stopped', scope: 'full', reasonCode: 'G-DATA-03', activeReleaseId: releaseId,
    lastAttemptAt: fetchedAt, lastFailure: { attemptedAt: fetchedAt, reasonCode: 'G-DATA-03' },
  });
  await json(root, 'calculations/' + releaseId + '/inputs.json', { scope: 'critical-early', releaseId, market: { tradeDate }, fullMarket });
  await json(root, 'manifests/' + releaseId + '.json', {
    schema: 'imap.internal-release/v1', scope: 'critical-early', releaseId, inputs: { fullMarketSha256: sha256(canonicalJson(fullMarket)) },
  });
  return receipt;
}

test('JC-91 TEST/SYNTHETIC probe reads hashed candidates, date, original rows and each match condition without writes', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  const twse = await raw(root, TWSE_PROFILE_URL, [other]);
  await raw(root, TPEX_PROFILE_URL, [otcOther]);
  await raw(root, TWSE_NEW_LISTING_URL, listing);
  const delisting = await raw(root, TWSE_DELISTING_URL, [officialRow]);
  await raw(root, TWSE_DELISTING_URL, [], '2026-11-19T10:31:01.000Z');
  await raw(root, tpex, tpexDocument(Array.from({ length: 10 }, (_, i) => [String(9100 + i), 'TEST', '115-11-17']), 11));
  const pageRow = [stock.code, stock.officialName, '115-11-20'];
  await raw(root, tpexPage, { date: '2026', totalCount: 11, data: [pageRow] }, '2026-11-19T10:30:15.000Z');
  const before = await tree(root);
  const result = probeUniverseRemoval(root, receipt, stock.code);
  assert.deepEqual(await tree(root), before);
  assert.deepEqual(result.baseline, { evidence: 'status-in-attempt-window', releaseId, tradeDate: baselineDate, row: stock });
  assert.equal(result.exactAttemptSources, 'unknown');
  assert.equal(result.profiles.TWSE.contains, false);
  assert.equal(result.profiles.TWSE.candidates[0].rawSha256, twse.rawSha256);
  assert.equal(result.profiles.TPEx.contains, false);
  const found = result.officialActions.find(source => source.url === TWSE_DELISTING_URL);
  assert.equal(found.candidates.length, 1);
  assert.equal(found.candidates[0].rawSha256, delisting.rawSha256);
  const row = found.candidates[0].rows[0];
  assert.deepEqual(row.officialRow, officialRow);
  assert.deepEqual(row.checks, { code: true, kind: true, meetsBaselineDate: true, onOrBeforeTradeDate: true,
    fromMarket: true, toMarket: true, legacyName: false, name: true, nameMatch: 'baseline-official-name' });
  assert.equal(row.acceptedByLegacyMatches, false);
  assert.equal(row.acceptedByCurrentMatches, true);
  const page = result.officialActions.find(source => source.url === tpexPage).candidates[0].rows[0];
  assert.deepEqual(page.officialRow, pageRow);
  assert.equal(page.checks.fromMarket, false);
  assert.equal(page.checks.onOrBeforeTradeDate, false);
  t.diagnostic('TEST/SYNTHETIC ' + JSON.stringify({
    tradeDate: result.attempt.tradeDate, baseline: result.baseline, exactAttemptSources: result.exactAttemptSources,
    profileContains: { TWSE: result.profiles.TWSE.contains, TPEx: result.profiles.TPEx.contains },
    officialAction: { url: found.url, rawSha256: found.candidates[0].rawSha256, ...row },
  }));
});

test('JC-91 TEST/SYNTHETIC probe keeps ambiguous, missing, invalid, and out-of-window evidence unknown', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  await json(root, 'site/status.json', { schema: 'imap.status/v1', lastAttemptAt: '2026-11-20T10:30:00.000Z' });
  await raw(root, TWSE_PROFILE_URL, [other]);
  await raw(root, TWSE_PROFILE_URL, [{ ...other, 公司代號: stock.code }], '2026-11-19T10:30:11.000Z');
  const invalid = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, DelistingDate: '1151131' }]);
  await raw(root, TWSE_NEW_LISTING_URL, listing, '2026-11-19T10:29:59.000Z');
  await raw(root, tpex, tpexDocument());
  const result = probeUniverseRemoval(root, receipt, stock.code);
  assert.equal(result.baseline.row, 'unknown');
  assert.equal(result.profiles.TWSE.contains, 'unknown');
  assert.deepEqual(result.profiles.TWSE.candidates.map(row => row.contains).sort(), [false, true]);
  assert.equal(result.profiles.TPEx.contains, 'unknown');
  assert.equal(result.officialActions.find(source => source.url === TWSE_NEW_LISTING_URL).candidates.length, 0);
  const action = result.officialActions.find(source => source.url === TWSE_DELISTING_URL).candidates[0];
  assert.equal(action.rawSha256, invalid.rawSha256);
  assert.equal(action.parseStatus, 'rejected-by-migration-parser');
  assert.equal(action.rawRows[0].DelistingDate, '1151131');
  assert.equal(probeUniverseRemoval(root, receipt, stock.code, releaseId).baseline.evidence, 'operator-selected');
  await json(root, 'manifests/' + releaseId + '.json', { releaseId });
  assert.equal(probeUniverseRemoval(root, receipt, stock.code, releaseId).baseline.tradeDate, 'unknown');
});

test('JC-91 TEST/SYNTHETIC TWSE formatting aliases preserve the original row and bind the match marker', async t => {
  const root = await tmp(t);
  const exact = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, Company: 'TEST-KY' }]);
  assert.equal(findOfficialMigration(criteria, [exact]).record.nameMatch, undefined);
  const both = await raw(root, TWSE_DELISTING_URL, [officialRow, { ...officialRow, Company: 'TEST-KY' }]);
  assert.equal(findOfficialMigration(criteria, [both]).record.name, 'TEST-KY');
  assert.equal(verifyMigrationReceipt(findOfficialMigration(criteria, [both]), criteria), true);
  const source = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, Company: '　ＴＥＳＴ－ＫＹ　' }]);
  const event = findOfficialMigration(criteria, [source]);
  assert.equal(event.record.nameMatch, 'baseline-name-normalized');
  assert.equal(event.record.officialRow.Company, '　ＴＥＳＴ－ＫＹ　');
  assert.equal(verifyMigrationReceipt(event, criteria), true);
  delete event.record.nameMatch;
  assert.equal(verifyMigrationReceipt(event, criteria), false);
  const missingSuffix = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, Company: 'TEST' }]);
  assert.equal(findOfficialMigration(criteria, [missingSuffix]), null);
});

test('JC-91 TEST/SYNTHETIC TPEx delisting still requires the exact baseline full name', async t => {
  const root = await tmp(t);
  const tpexCriteria = { ...criteria, fromMarket: 'TPEx', officialName: 'TEST股份有限公司' };
  const exact = await raw(root, tpex, tpexDocument([[stock.code, 'TEST股份有限公司', '115-11-18']]));
  const alias = await raw(root, tpex, tpexDocument([[stock.code, 'ＴＥＳＴ股份有限公司', '115-11-18']]));
  assert.equal(findOfficialMigration(tpexCriteria, [exact]).record.name, tpexCriteria.officialName);
  assert.equal(findOfficialMigration(tpexCriteria, [alias]), null);
});

test('JC-91 TEST/SYNTHETIC TWSE abbreviation admits a Unicode compatibility ideograph', async t => {
  const root = await tmp(t);
  const alias = '金鼎-KY';
  const source = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, Company: alias }]);
  const aliasCriteria = { ...criteria, name: '金鼎-KY' };
  const receipt = findOfficialMigration(aliasCriteria, [source]);
  assert.equal(receipt?.record.nameMatch, 'baseline-name-normalized');
  assert.equal(receipt.record.officialRow.Company, alias);
  assert.equal(verifyMigrationReceipt(receipt, aliasCriteria), true);
});

test('JC-91 TEST/SYNTHETIC TWSE company full name requires an exact match', async t => {
  const root = await tmp(t);
  const exact = await raw(root, TWSE_DELISTING_URL, [officialRow]);
  const alias = await raw(root, TWSE_DELISTING_URL, [{ ...officialRow, Company: 'ＴＥＳＴ 能源有限公司' }]);
  assert.equal(findOfficialMigration(criteria, [exact]).record.nameMatch, 'baseline-official-name');
  assert.equal(findOfficialMigration(criteria, [alias]), null);
});

test('JC-91 TEST/SYNTHETIC an action table with a missing code leaves row presence unknown', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  const withoutCode = { Company: stock.officialName, DelistingDate: '1151118' };
  const missing = await raw(root, TWSE_DELISTING_URL, [withoutCode]);
  const partial = await raw(root, TWSE_DELISTING_URL, [withoutCode, officialRow], '2026-11-19T10:30:15.000Z');
  const actions = probeUniverseRemoval(root, receipt, stock.code).officialActions.find(source => source.url === TWSE_DELISTING_URL);
  const missingCandidate = actions.candidates.find(row => row.rawSha256 === missing.rawSha256);
  assert.equal(missingCandidate.rawRows, 'unknown');
  assert.equal(missingCandidate.parseStatus, 'unknown');
  const partialCandidate = actions.candidates.find(row => row.rawSha256 === partial.rawSha256);
  assert.deepEqual(partialCandidate.rawRows, [officialRow]);
  assert.equal(partialCandidate.parseStatus, 'unknown');
  assert.equal(partialCandidate.rows[0].acceptedByCurrentMatches, 'unknown');
});

test('JC-91 TEST/SYNTHETIC missing baseline market leaves name and verdict unknown unless the date rules it out', async t => {
  const root = await tmp(t);
  const { market: _omitted, ...stockWithoutMarket } = stock;
  const receipt = await stoppedAttempt(root, { ...baseline, stocks: [stockWithoutMarket] });
  await raw(root, TWSE_DELISTING_URL, [officialRow, { ...officialRow, DelistingDate: '1151120' }]);
  const candidates = probeUniverseRemoval(root, receipt, stock.code).officialActions.find(source => source.url === TWSE_DELISTING_URL).candidates;
  const [dated, future] = candidates[0].rows;
  assert.equal(dated.checks.fromMarket, 'unknown');
  assert.equal(dated.checks.legacyName, 'unknown');
  assert.equal(dated.checks.name, 'unknown');
  assert.equal(dated.acceptedByLegacyMatches, 'unknown');
  assert.equal(dated.acceptedByCurrentMatches, 'unknown');
  assert.equal(future.checks.onOrBeforeTradeDate, false);
  assert.equal(future.acceptedByCurrentMatches, false);
});

test('JC-91 TEST/SYNTHETIC an action without a company name leaves the row verdict unknown', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  const withoutName = { Code: stock.code, DelistingDate: '1151118' };
  await raw(root, TWSE_DELISTING_URL, [withoutName]);
  const candidates = probeUniverseRemoval(root, receipt, stock.code).officialActions.find(source => source.url === TWSE_DELISTING_URL).candidates;
  const [row] = candidates[0].rows;
  assert.deepEqual(row.officialRow, withoutName);
  assert.equal(row.checks.name, 'unknown');
  assert.equal(row.acceptedByCurrentMatches, 'unknown');
});

test('JC-91 TEST/SYNTHETIC a profile without a code column leaves presence unknown', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  await raw(root, TWSE_PROFILE_URL, [{ 公司簡稱: stock.name, 產業別: '01' }]);
  assert.equal(probeUniverseRemoval(root, receipt, stock.code).profiles.TWSE.contains, 'unknown');
});

test('JC-91 TEST/SYNTHETIC incomplete profile fields leave presence unknown and keep the identifiable raw row', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  const partial = { 公司代號: stock.code };
  await raw(root, TPEX_PROFILE_URL, [otcOther, partial]);
  const result = probeUniverseRemoval(root, receipt, stock.code);
  assert.equal(result.profiles.TPEx.contains, 'unknown');
  assert.deepEqual(result.profiles.TPEx.candidates[0].rawRows, [partial]);
});

test('JC-91 TEST/SYNTHETIC probe skips a hash-valid JSON null index and continues reading verified profiles', async t => {
  const root = await tmp(t);
  const receipt = await stoppedAttempt(root);
  await raw(root, TWSE_PROFILE_URL, [other]);
  await json(root, 'indices/' + sha256(canonicalJson(null)) + '.json', null);
  assert.equal(probeUniverseRemoval(root, receipt, stock.code).profiles.TWSE.contains, false);
});

test('JC-91 TEST/SYNTHETIC missing, future, old, mismatched names and wrong market keep C05 and affected code', async t => {
  const root = await tmp(t);
  const profileSources = { TWSE: await raw(root, TWSE_PROFILE_URL, [other]), TPEx: await raw(root, TPEX_PROFILE_URL, []) };
  const current = { code: other.公司代號, name: other.公司簡稱, market: 'TWSE' };
  const previous = { ...baseline, stocks: [...baseline.stocks, current] };
  for (const [twseRows, tpexRows] of [
    [[], []],
    [[{ ...officialRow, DelistingDate: '1151120' }], []],
    [[{ ...officialRow, DelistingDate: '1151112' }], []],
    [[{ ...officialRow, Company: 'TEST another company' }], []],
    [[], [[stock.code, stock.officialName, '115-11-18']]],
  ]) {
    const documents = new Map([[TWSE_NEW_LISTING_URL, listing], [TWSE_DELISTING_URL, twseRows], [tpex, tpexDocument(tpexRows)]]);
    await assert.rejects(resolveOfficialUniverseChanges({
      tradeDate, baseline: previous, profiles: [current],
      profileSources, root, fetchImpl: async url => {
        assert.ok(documents.has(url), 'TEST only exact action sources');
        return Response.json(documents.get(url));
      },
    }), error => {
      const detail = stopDetail(error, { step: 'S3' });
      assert.equal(detail.code, 'C05', error.message);
      assert.equal(detail.subcase, 'official universe removal lacks effective announcement');
      assert.deepEqual(detail.affectedStockCodes, [stock.code]);
      return true;
    });
  }
});

const jc92Stock = { ...stock, name: '永冠-KY', officialName: '永冠能源科技集團有限公司' };
const jc92Row = { Code: jc92Stock.code, Company: jc92Stock.name, DelistingDate: '115/11/18' };
const jc92Baseline = { ...baseline, tradeDate: '2026-11-18', stocks: [jc92Stock] };

for (const { label, rows, verdict } of [
  { label: 'baseline-day delisting', rows: [jc92Row], verdict: true },
  { label: 'delisting before baseline', rows: [{ ...jc92Row, DelistingDate: '115/11/17' }], verdict: false },
  { label: 'delisting after trade day', rows: [{ ...jc92Row, DelistingDate: '115/11/20' }], verdict: false },
  { label: 'delisting row absent', rows: [], verdict: false },
]) {
  test('JC-92 TEST/SYNTHETIC 1589 ' + label + ' keeps probe and official universe in agreement', async t => {
    const root = await tmp(t);
    const current = { code: other.公司代號, name: other.公司簡稱, market: 'TWSE' };
    const otc = { code: otcOther.SecuritiesCompanyCode, name: otcOther.CompanyAbbreviation, market: 'TPEx' };
    const prior = { ...jc92Baseline, stocks: [jc92Stock, current, otc] };
    const receipt = await stoppedAttempt(root, prior);
    const profileSources = { TWSE: await raw(root, TWSE_PROFILE_URL, [other]), TPEx: await raw(root, TPEX_PROFILE_URL, [otcOther]) };
    await raw(root, TWSE_DELISTING_URL, rows);
    const probe = probeUniverseRemoval(root, receipt, jc92Stock.code);
    assert.equal(probe.baseline.tradeDate, prior.tradeDate);
    assert.equal(probe.profiles.TWSE.contains, false);
    assert.equal(probe.profiles.TPEx.contains, false);
    const candidate = probe.officialActions.find(source => source.url === TWSE_DELISTING_URL).candidates[0];
    assert.deepEqual(candidate.rawRows, rows);
    if (rows.length) {
      assert.equal(candidate.rows[0].acceptedByCurrentMatches, verdict);
      assert.equal(candidate.rows[0].acceptedByLegacyMatches, false);
      assert.equal(candidate.rows[0].checks.meetsBaselineDate, label !== 'delisting before baseline');
    } else assert.deepEqual(candidate.rows, []);

    const documents = new Map([[TWSE_NEW_LISTING_URL, listing], [TWSE_DELISTING_URL, rows], [tpex, tpexDocument()]]);
    const admission = resolveOfficialUniverseChanges({
      tradeDate, baseline: prior, profiles: [current, otc], profileSources, root, fetchImpl: async url => {
        assert.ok(documents.has(url), 'TEST only exact action sources');
        return Response.json(documents.get(url));
      },
    });
    if (verdict) {
      const { events, context } = await admission;
      assert.equal(events.length, 1);
      assert.equal(events[0].date, prior.tradeDate);
      assert.equal(verifyMigrationReceipt(events[0], {
        ...jc92Stock, kind: 'delisting', fromMarket: 'TWSE', baselineDate: prior.tradeDate, tradeDate,
      }, context.contextSha256), true);
    } else {
      await assert.rejects(admission, error => {
        const detail = stopDetail(error, { step: 'S3' });
        assert.equal(detail.code, 'C05');
        assert.equal(detail.subcase, 'official universe removal lacks effective announcement');
        assert.deepEqual(detail.affectedStockCodes, [jc92Stock.code]);
        t.diagnostic('TEST/SYNTHETIC STOP ' + JSON.stringify(detail));
        return true;
      });
    }
    t.diagnostic('TEST/SYNTHETIC probe ' + JSON.stringify(candidate.rows));
  });
}

test('JC-92 TEST/SYNTHETIC probe leaves a missing baseline date unknown on the delisting day', async t => {
  const root = await tmp(t);
  const { tradeDate: _omitted, ...undated } = jc92Baseline;
  const receipt = await stoppedAttempt(root, undated);
  await raw(root, TWSE_DELISTING_URL, [jc92Row]);
  const probe = probeUniverseRemoval(root, receipt, jc92Stock.code);
  assert.equal(probe.baseline.tradeDate, 'unknown');
  const [row] = probe.officialActions.find(source => source.url === TWSE_DELISTING_URL).candidates[0].rows;
  assert.equal(row.checks.meetsBaselineDate, 'unknown');
  assert.equal(row.acceptedByCurrentMatches, 'unknown');
});

test('JC-92 TEST/SYNTHETIC same-day listing and both market-transfer directions still require a later date', async t => {
  const root = await tmp(t);
  const listingTable = note => ({ ...listing, data: [[jc92Stock.code, jc92Stock.name, '115.11.18', note]] });
  const listingSource = await raw(root, TWSE_NEW_LISTING_URL, listingTable(''));
  const forward = await raw(root, TWSE_NEW_LISTING_URL, listingTable('櫃轉市'));
  const left = await raw(root, TWSE_DELISTING_URL, [jc92Row]);
  const right = await raw(root, TPEX_PROFILE_URL, [{
    ...otcOther, SecuritiesCompanyCode: jc92Stock.code, CompanyAbbreviation: jc92Stock.name, DateOfListing: '115/11/18',
  }]);
  for (const [markets, sources] of [
    [{ kind: 'listing', toMarket: 'TWSE' }, [listingSource]],
    [{ kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE' }, [forward]],
    [{ kind: 'market-transfer', fromMarket: 'TWSE', toMarket: 'TPEx' }, [left, right]],
  ]) {
    const criteria = { code: jc92Stock.code, name: jc92Stock.name, tradeDate, ...markets };
    const earlier = { ...criteria, baselineDate: '2026-11-17' };
    const onDay = { ...criteria, baselineDate: jc92Baseline.tradeDate };
    // Listing sources are captured CAS fixtures rather than the historical pin.
    const captured = sources.map(source => ({ ...source, provenance: 'controlled-cas/v1' }));
    const receipt = findOfficialMigration(earlier, captured);
    assert.ok(receipt, 'TEST later date accepted for ' + JSON.stringify(markets));
    assert.equal(verifyMigrationReceipt(receipt, earlier), true);
    assert.equal(findOfficialMigration(onDay, captured), null);
    assert.equal(verifyMigrationReceipt(receipt, onDay), false);
  }
});

for (const nameMatch of ['legacy', 'baseline-official-name']) {
  test('JC-92 TEST/SYNTHETIC baseline-day exact match preserves later ' + nameMatch + ' delisting receipt bytes', async t => {
    const root = await tmp(t);
    const criteria = { ...jc92Stock, kind: 'delisting', fromMarket: 'TWSE', baselineDate: jc92Baseline.tradeDate, tradeDate };
    const name = nameMatch === 'legacy' ? jc92Stock.name : jc92Stock.officialName;
    const later = { ...jc92Row, Company: name, DelistingDate: '115/11/19' };
    const both = await raw(root, TWSE_DELISTING_URL, [jc92Row, later]);
    // The old rule excluded the first row while retaining the original document in the receipt.
    const expected = { code: jc92Stock.code, date: tradeDate, kind: 'delisting', ...both,
      record: { code: jc92Stock.code, date: tradeDate, kind: 'delisting', name, fromMarket: 'TWSE', officialRow: later,
        ...(nameMatch === 'legacy' ? {} : { nameMatch }) },
    };
    const event = findOfficialMigration(criteria, [both]);
    assert.equal(canonicalJson(event), canonicalJson(expected));
    assert.equal(verifyMigrationReceipt(expected, criteria), true);
    t.diagnostic('TEST/SYNTHETIC preserved canonical receipt SHA256 ' + sha256(canonicalJson(event)));
  });
}

test('JC-92 TEST/SYNTHETIC same-day fallback keeps contradictory listings and conflicting later rows blocked', async t => {
  const root = await tmp(t);
  const criteria = { ...jc92Stock, kind: 'delisting', fromMarket: 'TWSE', baselineDate: jc92Baseline.tradeDate, tradeDate };
  const sameDay = await raw(root, TWSE_DELISTING_URL, [jc92Row]);
  const listingSource = await raw(root, TWSE_NEW_LISTING_URL, { ...listing,
    data: [[jc92Stock.code, jc92Stock.name, '115.11.18', '']],
  });
  assert.throws(() => findOfficialMigration(criteria, [sameDay, { ...listingSource, provenance: 'controlled-cas/v1' }]),
    /conflicting official migrations/);
  const conflicting = await raw(root, TWSE_DELISTING_URL,
    [jc92Row, ...['115/11/19', '115/11/20'].map(DelistingDate => ({ ...jc92Row, DelistingDate }))]);
  assert.throws(() => findOfficialMigration({ ...criteria, tradeDate: '2026-11-20' }, [conflicting]), /conflicting official migrations/);
});
