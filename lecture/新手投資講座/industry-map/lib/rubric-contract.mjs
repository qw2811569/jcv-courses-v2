export const RENEWAL_VERSION = '2027-01-04-negval-q1-candidate';
export const negativeEngine = version => ['2026-10-09-negval', RENEWAL_VERSION].includes(version);

// Preserve the historical text bytes; new windows keep the year explicit.
export function catalystLabel(quarter) {
  if (!/^\d{4}Q[1-4]$/.test(quarter)) throw new TypeError('unknown catalyst quarter');
  return quarter === '2026Q4' ? quarter.slice(4) : quarter;
}
