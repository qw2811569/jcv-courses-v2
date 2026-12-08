import { parseJson, readRef } from './contracts.mjs';

const exchangeRoutes = {
  'www.twse.com.tw': /^\/(?:rwd\/zh\/afterTrading|exchangeReport)\/BWIBBU_d\/?$/i,
  'www.tpex.org.tw': /^\/www\/zh-tw\/afterTrading\/peQryDate\/?$/i,
};
const exchangeQuery = {
  date: /^(?:\d{7,8}|\d{3,4}\/\d{2}\/\d{2}|\d{3,4}-\d{2}-\d{2})$/,
  selectType: /^(?:ALL|[0-9]{2})$/,
  response: /^(?:html|json|csv)$/,
};

export function publicResearchLink(value) {
  try {
    const url = new URL(value);
    if (!/^https:\/\/[^/\s\\]+(?:[/?#][^\s\\]*)?$/i.test(value) || url.username || url.password || url.port) return null;
    url.hash = '';
    if (!url.search) return url.href;
    // Only recognized public daily-table routes have known query parameters.
    const exchangeHost = url.hostname.startsWith('www.') ? url.hostname : `www.${url.hostname}`;
    if (!Object.hasOwn(exchangeRoutes, exchangeHost) || !exchangeRoutes[exchangeHost].test(url.pathname)) return null;
    const query = new URLSearchParams();
    for (const [key, pattern] of Object.entries(exchangeQuery)) {
      const values = url.searchParams.getAll(key);
      if (values.length > 1 || (values.length === 1 && !pattern.test(values[0]))) return null;
      if (values.length) query.set(key, values[0]);
    }
    if (!query.has('date')) return null;
    url.search = query.toString();
    return url.href;
  } catch {
    return null;
  }
}

const atPointer = (document, pointer) => pointer.slice(1).split('/').reduce((node, key) => node[key], document);

/** Called only after admission has checked the same intake bytes and pointers. */
export function projectResearchDisclosure(scoring, { root, evidenceByHash }) {
  const { fieldEvidenceRef, disclosures, valuationSources } = scoring;
  const { sha256 } = fieldEvidenceRef;
  if (!evidenceByHash.has(sha256)) {
    const document = parseJson(readRef(fieldEvidenceRef, { root }));
    evidenceByHash.set(sha256, { document, sourcesByPath: new Map(document.sources.map(source => [source.path, source])) });
  }
  const { document, sourcesByPath } = evidenceByHash.get(sha256);
  const sources = refs => {
    const links = refs.map(ref => {
      const source = sourcesByPath.get(ref.path);
      return source?.sha256 === ref.sha256 ? publicResearchLink(source.url) : null;
    });
    return { originals: [...new Set(links.filter(Boolean))], hasUnlinkedOriginals: links.includes(null) };
  };

  const fields = disclosures.filter(item => item.status !== 'direct').map(({ field, status, points, sourcePointer }) => {
    const original = atPointer(document, sourcePointer);
    if (status === 'no-proxy') {
      const from = original.map(query => query.from).sort().at(-1);
      const through = original.map(query => query.through).sort()[0];
      return { field, points, proxy: null, checkedWindow: { from, through },
        ...sources(original.flatMap(query => [query.readback, ...query.originals])) };
    }
    const { kind, periodStart, periodEnd, inputs } = atPointer(document, sourcePointer.slice(0, -'/original'.length));
    const proxy = { kind, periodStart, periodEnd, event: null };
    if (kind === 'event-milestone') {
      const { milestone, timing, date, recognitionBasis } = inputs;
      proxy.event = { milestone, timing, date, recognitionBasis };
    }
    return { field, points, proxy, checkedWindow: null, ...sources([original]) };
  });

  const valuation = atPointer(document, valuationSources.valuePointer);
  let benchmark = null;
  if (valuationSources.peerObservationPointer) {
    const target = atPointer(document, valuationSources.targetObservationPointer);
    const peer = atPointer(document, valuationSources.peerObservationPointer);
    benchmark = { observationDate: peer.date, peerCode: peer.code, peerMarket: peer.market,
      multiple: valuation.method === 'pe' ? peer.multiple : null, epsPeriodEnd: target.denominator?.periodEnd ?? null,
      ...sources([peer.dailyTable, target.dailyTable]) };
  }
  return { fields, benchmark };
}
