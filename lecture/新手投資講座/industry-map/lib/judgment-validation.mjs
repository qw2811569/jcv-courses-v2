import fs from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { RENEWAL_VERSION } from './rubric-contract.mjs';

// Local schemas only; no remote schema loading or live data.
const ajv = new Ajv2020({ allErrors: true, strict: false });
const read = name => JSON.parse(fs.readFileSync(new URL('../schema/' + name, import.meta.url), 'utf8'));
const judgment = ajv.compile(read('judgment-v2.schema.json'));
const rubric = ajv.compile(read('rubric-v1.schema.json'));
const rubricV2 = ajv.compile(read('rubric-v2.schema.json'));
const rubric2027 = ajv.compile(read('rubric-2027-q1.schema.json'));

function validate(validator, value, label) {
  if (!validator(value)) throw new TypeError(`${label}: ${ajv.errorsText(validator.errors)}`);
  const checkDates = item => {
    if (!item || typeof item !== 'object') return;
    for (const [key, val] of Object.entries(item)) {
      if (['observedAt', 'validUntil', 'periodEnd', 'date', 'start', 'end', 'effectiveFrom', 'effectiveTo'].includes(key)) {
        if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)
            && (!Number.isFinite(Date.parse(val)) || new Date(val).toISOString().slice(0, 10) !== val)) {
          throw new RangeError(`invalid calendar date: ${val}`);
        }
      }
      checkDates(val);
    }
    if (item.observedAt && item.validUntil && item.observedAt > item.validUntil) throw new RangeError('observedAt after validUntil');
    if (item.start && item.end && item.start > item.end) throw new RangeError('window start after end');
    // The former fixed effectiveTo also excluded reversed rubric windows.
    if (item.effectiveFrom && item.effectiveTo && item.effectiveFrom > item.effectiveTo) throw new RangeError('effectiveFrom after effectiveTo');
    if (item.sources && item.validUntil) {
      for (const source of item.sources) {
        if (source.validUntil && item.validUntil > source.validUntil) throw new RangeError('parent validUntil exceeds source validity');
      }
    }
  };
  checkDates(value);
  return value;
}

export const validateJudgment = bundle => {
  validate(judgment, bundle, 'judgment-v2');
  const ids = new Set();
  for (const row of bundle.directions) {
    if (ids.has(row.id)) throw new TypeError(`duplicate direction id ${row.id}`);
    ids.add(row.id);
    if (!row.members.includes(row.representative.code)) throw new TypeError('representative must be in members');
  }
  return bundle;
};
export const validateRubric = value => validate(value.version === RENEWAL_VERSION ? rubric2027 : value.version === '2026-10-09-negval' ? rubricV2 : rubric, value, 'rubric');
