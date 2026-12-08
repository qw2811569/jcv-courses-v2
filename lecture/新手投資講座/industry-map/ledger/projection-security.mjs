// Export policy is deliberately independent of the research source objects.
export const projectionReasonCodes = Object.freeze([
  'missing_snapshot', 'missing_metric', 'stale_snapshot', 'ambiguous_period', 'identity_change',
  'unsupported_rule', 'source_revision', 'incomplete_window', 'missing_baseline', 'calendar_unavailable', 'awaiting_data',
]);
export const blindspotCodes = Object.freeze([
  ...projectionReasonCodes, 'undetermined', 'ledger_failed', 'pipeline_stopped', 'early_only',
  'unregistered_claims', 'a_registration_unknown', 'expired_evidence', 'eps_window_stale', 'financial_period_stale',
  'missing_daily', 'report_stale', 'unmapped_issue', 'public_reference_withheld', 'projection_blocked',
]);
export const publicFieldPattern = '^(?:scores\\.rank|valuation(?:\\.eps)?|catalyst|factors\\.(?:轉|缺|漲|財))(?:\\.sources\\[[0-9]+\\])?$';

/** Only reviewed official public endpoints; unknown origins/paths are withheld. */
export function publicReference(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || /%|\\/.test(url.pathname)) return null;
    const policies = [
      { origin: 'https://www.twse.com.tw', path: /^\/(?:|zh\/|en\/|zh\/page\/trading\/exchange\/STOCK_DAY\.html|exchangeReport\/STOCK_DAY)$/, query: { date: /^\d{8}$/, stockNo: /^\d{4,6}$/, response: /^(?:json|csv)$/ } },
      { origin: 'https://www.tpex.org.tw', path: /^\/(?:|zh-tw\/|en-us\/)$/, query: {} },
      { origin: 'https://mops.twse.com.tw', path: /^\/(?:|mops\/web\/t05st03|mops\/web\/t163sb04)$/, query: { co_id: /^\d{4,6}$/, year: /^\d{3,4}$/, season: /^0?[1-4]$/ } },
    ];
    const policy = policies.find(p => p.origin === url.origin && p.path.test(url.pathname));
    if (!policy) return null;
    const cleaned = new URL(url.origin + url.pathname);
    for (const [key, pattern] of Object.entries(policy.query)) {
      const values = url.searchParams.getAll(key);
      if (values.length === 1 && pattern.test(values[0])) cleaned.searchParams.set(key, values[0]);
    }
    return cleaned.href;
  } catch { return null; }
}

/** Never return the offending value or exception text in an outward receipt. */
export function assertNoLeaks(value, canaries = []) {
  const json = JSON.stringify(value);
  const variants = [json];
  for (let i = 0; i < 3; i++) {
    try { variants.push(decodeURIComponent(variants.at(-1))); } catch { break; }
  }
  const unsafe = /CANARY[_-]|(?:api[_-]?key|access[_-]?token|authorization|password|cookie)\s*[:=]|\bsk-[A-Za-z0-9_-]{12,}|file:\/\/|(?:\/home\/|\/Users\/|\/tmp\/|\/etc\/|\/mnt\/|\/var\/)|[A-Za-z]:\\\\|~\/|勝率|買點|賣點/i;
  if (variants.some(text => unsafe.test(text) || canaries.some(marker => typeof marker === 'string' && marker.length > 0 && text.includes(marker)))) throw new Error('projection_sensitive_content');
}
