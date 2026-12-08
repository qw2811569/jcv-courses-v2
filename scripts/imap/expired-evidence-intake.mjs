import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { dateValue, sha256 } from '../../lecture/新手投資講座/industry-map/lib/core-data.mjs';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';

const schemaBytes = readFileSync(new URL('./schema/expired-evidence-disposition-v1.schema.json', import.meta.url));
const schema = JSON.parse(schemaBytes);
const schemaVersion = schema.properties.schema.const;
const dispositions = schema.$defs.row.properties.disposition.enum;

function validDate(value) {
  try { dateValue(value); return true; }
  catch { return false; }
}

function validInstant(value) {
  return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)
    && validDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

function validUrl(value) {
  try {
    const url = new URL(value);
    return !/\s|\\/.test(value) && url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addFormat('date', validDate).addFormat('date-time', validInstant).addFormat('uri', validUrl);
const validateResult = ajv.compile(schema);
const validateKey = ajv.getSchema(schema.$id + '#/$defs/key');
const validatePopulation = ajv.compile({
  type: 'object',
  required: ['source', 'rows'],
  properties: {
    source: { type: 'object', required: ['asOfDate'], properties: { asOfDate: { type: 'string', format: 'date' } } },
    candidateCount: { type: 'integer', minimum: 1 },
    rows: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        allOf: [{ $ref: schema.$id + '#/$defs/key' }],
        required: ['oldValidUntil'],
        properties: { oldValidUntil: { type: 'string', format: 'date' } }
      }
    }
  }
});

const inputError = (input, path, rule) => ({ input, path, rule });
const keyOf = ({ directionId, code, field }, alternate = field) => JSON.stringify([directionId, code, alternate]);
const ordered = values => [...values].sort().map(key => {
  const [directionId, code, field] = JSON.parse(key);
  return { directionId, code, field };
});

function indexRows(rows) {
  const byKey = new Map();
  const duplicates = new Set();
  for (const row of rows) {
    if (!validateKey(row)) continue;
    const key = keyOf(row);
    if (byKey.has(key)) duplicates.add(key);
    else byKey.set(key, row);
  }
  return { byKey, duplicates };
}

function readInput(file, input, errors) {
  let bytes;
  try { bytes = readFileSync(file); }
  catch { errors.push(inputError(input, '', 'unreadable')); return { hash: null }; }
  const hash = sha256(bytes);
  try {
    const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return { hash, value: JSON.parse(json) };
  } catch { errors.push(inputError(input, '', 'invalid_json_or_utf8')); return { hash }; }
}

function appendSchemaErrors(validator, input, value, errors) {
  if (value === undefined) return false;
  if (validator(value)) return true;
  // Keep paths and schema keywords only. Ajv params/messages can expose submitted values.
  for (const { instancePath, keyword, params } of validator.errors) {
    const path = keyword === 'required' ? instancePath + '/' + params.missingProperty : instancePath;
    errors.push(inputError(input, path, keyword));
  }
  return false;
}

function checkDispositionRules(result, population, populationIndex, resultIndex, errors) {
  const asOfDate = population.source.asOfDate;
  result.rows.forEach((row, index) => {
    const path = '/rows/' + index;
    const flag = (field, rule) => errors.push(inputError('disposition', path + field, rule));
    if (row.field === 'valuation.eps' && row.disposition !== 'withdraw'
        && resultIndex.get(keyOf(row, 'valuation'))?.disposition === 'withdraw') {
      flag('/disposition', 'withdrawn_valuation_requires_eps_withdrawal');
    }

    if (row.disposition !== 'update') return;
    const old = populationIndex.get(keyOf(row));
    if (row.validUntil < asOfDate || (old && row.validUntil <= old.oldValidUntil)) {
      flag('/validUntil', 'update_must_cover_population_date_and_extend_old_validity');
    }
    if (row.newValue.observedAt > row.validUntil) flag('/newValue/observedAt', 'observed_after_validity');
    for (const [sourceIndex, source] of row.sources.entries()) {
      if (source.validUntil < row.validUntil) flag('/sources/' + sourceIndex + '/validUntil', 'earlier_than_update_validity');
      if (source.observedAt > source.validUntil) flag('/sources/' + sourceIndex + '/observedAt', 'observed_after_validity');
    }

    if (row.field !== 'valuation') return;
    const child = resultIndex.get(keyOf(row, 'valuation.eps'));
    if (['pe', 'conditional'].includes(row.newValue.method)) {
      if (child?.disposition !== 'update') flag('/newValue/method', 'valuation_requires_eps_update');
      else if (child.validUntil !== row.validUntil) flag('/validUntil', 'valuation_and_eps_must_share_validity');
    } else if (child && child.disposition !== 'withdraw') {
      flag('/newValue/method', 'no_eps_method_requires_old_eps_withdrawal');
    }
  });
}

/** Read two local JSON files and return a deterministic receipt without publishing or mutating either file. */
export function intake(dispositionFile, populationFile) {
  const errors = [];
  const { hash: resultSha256, value: result } = readInput(dispositionFile, 'disposition', errors);
  const { hash: populationSha256, value: population } = readInput(populationFile, 'population', errors);
  const resultValid = appendSchemaErrors(validateResult, 'disposition', result, errors);
  const populationValid = appendSchemaErrors(validatePopulation, 'population', population, errors);
  const resultRows = Array.isArray(result?.rows) ? result.rows : [];
  const populationRows = Array.isArray(population?.rows) ? population.rows : [];
  const resultIndex = indexRows(resultRows);
  const populationIndex = indexRows(populationRows);

  if (resultValid && populationSha256 !== result.populationSha256) {
    errors.push(inputError('disposition', '/populationSha256', 'population_sha256_mismatch'));
  }
  if (populationValid) {
    if (population.candidateCount !== undefined && population.candidateCount !== populationRows.length) {
      errors.push(inputError('population', '/candidateCount', 'population_count_mismatch'));
    }
    populationRows.forEach((row, index) => {
      if (row.oldValidUntil >= population.source.asOfDate) {
        errors.push(inputError('population', '/rows/' + index + '/oldValidUntil', 'subject_not_expired'));
      }
    });
    if (resultValid) checkDispositionRules(result, population, populationIndex.byKey, resultIndex.byKey, errors);
  }

  const counts = Object.fromEntries(dispositions.map(disposition => [disposition, 0]));
  for (const row of resultRows) {
    if (dispositions.includes(row?.disposition)) counts[row.disposition]++;
  }
  const unmatchedKeys = ordered([...resultIndex.byKey.keys()].filter(key => !populationIndex.byKey.has(key)));
  const missingKeys = ordered([...populationIndex.byKey.keys()].filter(key => !resultIndex.byKey.has(key)));
  const duplicateKeys = { disposition: ordered(resultIndex.duplicates), population: ordered(populationIndex.duplicates) };
  const failed = errors.length || missingKeys.length || unmatchedKeys.length
    || duplicateKeys.disposition.length || duplicateKeys.population.length;
  return {
    schema: 'imap.expired-evidence-intake-receipt/v1',
    dispositionSchema: schemaVersion,
    schemaSha256: sha256(schemaBytes),
    dataClass: schema.properties.dataClass.enum.includes(result?.dataClass) ? result.dataClass : null,
    resultSha256, populationSha256, populationCount: populationIndex.byKey.size, counts,
    unmatchedKeys, duplicateKeys, missingKeys, validationErrors: errors,
    conclusion: failed ? 'RETURN' : 'PASS'
  };
}

if (isMainModule(import.meta.url)) {
  if (process.argv.length !== 4) {
    process.stderr.write('Usage: node scripts/imap/expired-evidence-intake.mjs <disposition.json> <population.json>\n');
    process.exitCode = 64;
  } else {
    const receipt = intake(process.argv[2], process.argv[3]);
    process.stdout.write(JSON.stringify(receipt, null, 2) + '\n');
    process.exitCode = receipt.conclusion === 'PASS' ? 0 : 1;
  }
}
