// U5 contracts are separate from legacy snapshot validators. No runtime dispatch.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { canonicalJson, canonicalSha256 } from './contracts.mjs';
import { need, same, isTimestamp } from './state.mjs';
import { publicResearchLink } from './research-disclosure.mjs';

const ajv = new Ajv2020({ strict: true, allErrors: true });
ajv.addFormat('date', date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
  && new Date(date).toISOString().slice(0, 10) === date);
ajv.addFormat('date-time', isTimestamp);
ajv.addFormat('public-source-url', value => publicResearchLink(value) === value);
for (const kind of ['assembled', 'packet', 'release', 'status']) {
  ajv.addSchema(JSON.parse(readFileSync(new URL(`../schema/rotation-${kind}-v1.schema.json`, import.meta.url))));
}
for (const file of ['rotation-policy-v1', 'rotation-qualification-test-v2']) {
  ajv.addSchema(JSON.parse(readFileSync(new URL(`../schema/${file}.schema.json`, import.meta.url))));
}
export const publicationHeader = kind => ({ schema: `imap.rotation-${kind}/v1`, version: 1,
  provenance: 'TEST/SYNTHETIC', channel: 'rotation' });

const proxyKinds = {
  漲: ['asp-change', 'asp-rise', 'announced-increase'],
  缺: ['lead-time-delta', 'lead-time-extension', 'full-utilization', 'full-capacity'],
  profitLink: ['event-milestone'],
};
const proxyPoints = { 漲: 7, 缺: 8, profitLink: 0 };

function validateDisclosure(row, kind) {
  const { fields, benchmark } = row.researchDisclosure;
  need(row.availability === 'active', 'ROTATION_NULL', 'research disclosure requires an active card');
  const hasSource = item => item.originals.length > 0 || item.hasUnlinkedOriginals;
  const valuationMatches = !benchmark || (benchmark.multiple === null
    ? row.valuation.method === 'none' && !row.valuation.comparable
    : row.valuation.method === 'pe' && row.valuation.comparable && row.valuation.fairValue && benchmark.epsPeriodEnd);
  need(new Set(fields.map(item => item.field)).size === fields.length
    && fields.every(item => {
      const { field, points, proxy, checkedWindow } = item;
      const calculated = field === 'profitLink' ? 0 : row.scores.breakdown[field];
      return hasSource(item) && points === calculated && points === (proxy ? proxyPoints[field] : 0)
        && (proxy ? checkedWindow === null && proxyKinds[field].includes(proxy.kind) && proxy.periodStart <= proxy.periodEnd
          && Boolean(proxy.event) === (field === 'profitLink')
          : checkedWindow && checkedWindow.from <= checkedWindow.through && checkedWindow.through <= row.close.date);
    })
    && valuationMatches && (!benchmark || (hasSource(benchmark) && benchmark.peerCode !== row.representative.code
      && benchmark.observationDate <= row.close.date)),
  'ROTATION_DISCLOSURE', 'disclosure points, proxy or valuation differ from the calculated card');
  if (kind === 'assembled') need(row.researchScoring && same(fields.map(({ field, points, proxy }) => ({
    field, points, status: proxy ? 'proxy' : 'no-proxy',
  })), row.researchScoring.disclosures.filter(item => item.status !== 'direct')
    .map(({ field, points, status }) => ({ field, points, status }))),
  'ROTATION_DISCLOSURE', 'public disclosure differs from the verified selection receipt');
  if (kind === 'packet') need(row.details.sources.every(({ url }) => publicResearchLink(url) === url),
    'ROTATION_DISCLOSURE', 'public research sources must use the same link projection');
}

export function validatePublication(kind, value) {
  const validate = ajv.getSchema(`https://schemas.jcv.invalid/imap/rotation-${kind}-v1.schema.json`);
  need(validate?.(value), 'ROTATION_PUBLICATION_SCHEMA', `${kind}: ${ajv.errorsText(validate?.errors)}`);
  if (value.coverage) {
    const c = value.coverage;
    need(c.active + c.carried + c.pending === 20 && c.label === `有效 ${c.active}/20`
      && value.scope === (c.active === 20 ? 'rotation-full' : 'rotation-partial'),
    'ROTATION_COVERAGE', 'exclusive counts/scope disagree');
    if (value.directions) {
      const rows = value.directions;
      need(same(rows.map(r => r.directionId).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1)),
        'ROTATION_COVERAGE', 'all twenty stable direction ids required');
      need(c.active === rows.filter(r => r.availability === 'active').length
        && c.carried === rows.filter(r => r.availability === 'carried').length, 'ROTATION_COVERAGE', 'counts differ from cards');
      const active = rows.filter(r => r.availability === 'active');
      for (const row of rows) {
        const available = row.availability === 'active';
        need(row.lastCompleteDate === null || row.lastCompleteDate <= value.evaluationDate,
          'ROTATION_COVERAGE', 'last complete date must not be in the future');
        need(available ? row.close !== null && row.scores !== null && row.rank !== null && row.valuation !== null && row.details !== null
          : row.close === null && row.scores === null && row.rank === null && row.valuation === null
            && row.details === null && row.reasonCodes.length > 0, 'ROTATION_NULL', 'pending values must be null, never yesterday or zero');
        need((row.availability === 'carried') === (row.carry !== null), 'ROTATION_CARRY_BINDING', 'carry is an exclusive category');
        if (row.valuation?.quality === null) need(row.valuation.method === 'none' && !row.valuation.comparable
          && row.valuation.fairValue === null && row.valuation.upsidePct === null && row.valuation.valuationScore === 0,
        'ROTATION_DISCLOSURE', 'missing valuation must have no comparable price or score');
        need(!row.researchScoring || available, 'ROTATION_NULL', 'research scoring requires an active card');
        if (row.researchDisclosure) validateDisclosure(row, kind);
        if (available) need(row.rank === 1 + active.filter(r => r.scores.total > row.scores.total).length
          && row.close.date === value.evaluationDate && row.lastCompleteDate === value.evaluationDate,
        'ROTATION_RANK', 'rank/date must derive only from active cards');
        if (row.carry) need(isTimestamp(row.carry.effectiveUntil) && isTimestamp(row.carry.effectiveFrom)
          && Date.parse(row.carry.effectiveFrom) <= Date.parse(value.cutoffAt)
          && Date.parse(value.cutoffAt) <= Date.parse(row.carry.effectiveUntil), 'ROTATION_CARRY_EXPIRED', 'carry outside exact interval');
      }
    }
  }
  return value;
}

/** No output refs in the identity: U3 can bind this intent before deriving selection. */
export function publicationIdentity({ policy, pool, input, state, cutoffAt, expectedCurrent }) {
  need(expectedCurrent === null || /^[a-f0-9]{64}$/.test(expectedCurrent), 'ROTATION_CAS', 'explicit prior commit required');
  const body = { schema: 'imap.rotation-publication-intent/TEST-v1', provenance: 'TEST/SYNTHETIC',
    policyRef: policy.ref, poolRef: pool.ref, inputRef: input.ref, priorStateRef: state.ref, cutoffAt, expectedCurrent };
  const commitId = canonicalSha256(body);
  const value = { ...body, commitId };
  return { commitId, value, bytes: canonicalJson(value), ref: { path: `intents/${commitId}.json`, sha256: canonicalSha256(value) } };
}
