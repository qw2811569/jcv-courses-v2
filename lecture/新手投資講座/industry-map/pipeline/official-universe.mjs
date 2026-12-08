import { canonicalJson, requireGate, sha256 } from '../lib/core-data.mjs';
import { verifyRawReceipt } from './raw-store.mjs';
import { findOfficialMigration, pinnedOfficialMigrationSources } from './market-migrations.mjs';
import { profileReconciliation, baselineProfileSources } from './profile-reconciliation.mjs';
import { fetchOfficialActionSources } from './official-actions.mjs';

export function baselineIdentity(baseline) { return baseline ? sha256(canonicalJson({ schema: baseline.schema, tradeDate: baseline.tradeDate, universe: baseline.universe?.sha256, stocks: baseline.stocks.map(({ code, name, officialName, market }) => Object.fromEntries(Object.entries({ code, name, officialName, market }).filter(([, value]) => value !== undefined))) })) : sha256('null'); }
export function officialUniverseDependencies({ baseline, profiles, tradeDate }) {
  if (!baseline) return { changed: false, actionSources: false, historical8908Only: false };
  const prior = new Map(baseline.stocks.map(row => [row.code, row])); const current = new Map(profiles.map(row => [row.code, row]));
  const changes = profiles.filter(row => prior.has(row.code) && prior.get(row.code).market !== row.market);
  const additions = profiles.some(row => !prior.has(row.code));
  const removals = baseline.stocks.some(row => !current.has(row.code));
  let pinApplies = false;
  if (changes.length === 1 && changes[0].code === '8908' && tradeDate) {
    pinApplies = Boolean(findOfficialMigration({ code: '8908', kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: baseline.tradeDate, tradeDate }, pinnedOfficialMigrationSources()));
  }
  const historical8908Only = changes.length === 1 && changes[0].code === '8908' && prior.get('8908').market === 'TPEx' && changes[0].market === 'TWSE'
    && !additions && !removals && pinApplies;
  return { changed: changes.length > 0 || additions || removals, actionSources: !historical8908Only && (changes.length > 0 || removals), historical8908Only };
}
export async function resolveOfficialUniverseChanges({ tradeDate, baseline, profiles, profileSources, closeSources = {}, root, fetchImpl }) {
  const baselineSha256 = baselineIdentity(baseline); const contextSha256 = sha256(canonicalJson({ tradeDate, baselineSha256 }));
  if (!baseline) return { events: [], context: null };
  const prior = new Map(baseline.stocks.map(row => [row.code, row])); const current = new Map(profiles.map(row => [row.code, row]));
  const dependencies = officialUniverseDependencies({ baseline, profiles, tradeDate });
  // Name-only changes are deliberately not actions in S2 and do not block.
  if (!dependencies.changed) return { events: [], context: null };
  const changes = profiles.filter(row => prior.has(row.code) && prior.get(row.code).market !== row.market);
  if (dependencies.historical8908Only) { const event = findOfficialMigration({ code: '8908', kind: 'market-transfer', fromMarket: 'TPEx', toMarket: 'TWSE', baselineDate: baseline.tradeDate, tradeDate }, pinnedOfficialMigrationSources()); requireGate(event, 'G-DATA-03', 'reviewed migration pin outside effective interval'); return { events: [event], context: null }; }
  const fetched = [];
  // Action sources are independent official transports.  A source outage does
  // not erase a conclusive receipt from another source, but an unresolved
  // change still fails closed below.
  if (dependencies.actionSources) {
    fetched.push(...await fetchOfficialActionSources({ tradeDate, baselineDate: baseline.tradeDate, fetchImpl, root }));
  }
  const sources = [...Object.values(profileSources), ...fetched];
  for (const source of sources) {
    requireGate(await verifyRawReceipt({ root, ...source }), 'G-DATA-03', 'official source absent from controlled CAS');
    source.provenance = 'controlled-cas/v1'; source.contextSha256 = contextSha256;
  }
  const events = []; const reconciliationSources = [];
  const reconcile = async row => {
    const saved = baselineProfileSources({ baseline, market: row.market, root }).map(source => ({ ...source, provenance: 'controlled-cas/v1', contextSha256 }));
    const currentQuote = { ...closeSources[row.market], provenance: 'controlled-cas/v1', contextSha256 };
    requireGate(await verifyRawReceipt({ root, ...currentQuote }), 'G-DATA-03', 'profile reconciliation current CAS unavailable');
    const proofSources = [...saved, currentQuote];
    const receipt = profileReconciliation({ baseline, current: row, tradeDate, profile: profileSources[row.market], sources: proofSources, contextSha256, evidenceRoot: root });
    reconciliationSources.push(...proofSources);
    return receipt;
  };
  for (const row of profiles) { const old = prior.get(row.code); let event = null;
    if (!old) event = findOfficialMigration({ code: row.code, kind: 'listing', name: row.name, toMarket: row.market, baselineDate: baseline.tradeDate, tradeDate }, sources);
    else if (old.market !== row.market) event = findOfficialMigration({ code: row.code, kind: 'market-transfer', name: row.name, fromMarket: old.market, toMarket: row.market, baselineDate: baseline.tradeDate, tradeDate }, sources);
    if (!old && !event) event = await reconcile(row);
    if (!old || old.market !== row.market) requireGate(event, 'G-DATA-03', 'official universe change lacks effective announcement', { affectedStockCodes: [row.code] }); if (event) events.push(event);
  }
  for (const old of baseline.stocks) if (!current.has(old.code)) { const event = findOfficialMigration({ code: old.code, kind: 'delisting', name: old.name, officialName: old.officialName, fromMarket: old.market, baselineDate: baseline.tradeDate, tradeDate }, sources); requireGate(event, 'G-DATA-03', 'official universe removal lacks effective announcement', { affectedStockCodes: [old.code] }); events.push(event); }
  sources.push(...reconciliationSources);
  const context = { schema: 'imap.official-context/v1', tradeDate, baselineSha256, contextSha256,
    sources: sources.map(({ url, rawSha256, fetchedAt }) => ({ url, rawSha256, fetchedAt })) };
  return { events, context, sources };
}
