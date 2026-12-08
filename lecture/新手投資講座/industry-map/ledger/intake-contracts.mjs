import Ajv2020 from 'ajv/dist/2020.js';
import { validateSnapshot } from '../lib/snapshot-validation.mjs';
import { sha256 } from '../lib/core-data.mjs';
import { adoptionRetryReasonCodes, adoptionRetryExceptionClasses } from './adoption-retry-errors.mjs';

export const eventKinds = ['adoption', 'adoption-intent', 'adoption-link', 'prediction', 'reconciliation', 'coverage', 'daily', 'failure', 'snapshot', 'outbox-completed', 'measurement'];
const sha = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const date = { type: 'string', format: 'date' };
const instant = { type: 'string', format: 'date-time' };
const object = { type: 'object' }, array = { type: 'array' };
const nullable = schema => ({ anyOf: [schema, { type: 'null' }] });
const count = { type: 'integer', minimum: 0 };
const envelope = (schema, properties, required = Object.keys(properties)) => ({
  type: 'object', required: [...(schema ? ['schema'] : []), ...required],
  properties: { ...(schema ? { schema: { const: schema } } : {}), ...properties },
});
// Admission schemas describe existing producer envelopes; stored event bytes never change.
const daily = envelope('imap.daily-blindspot/v1', {
  asOfDate: date, generatedAt: instant, lastSuccessfulFullRunAt: nullable(date),
  reportStatus: { enum: ['complete', 'interrupted', 'ledger_failed'] },
  coverage: nullable(envelope(null, { claims: count, registered: count, missingContract: count, missingMetric: count })),
  diagnostics: nullable(envelope(null, { registered: count, pending: count, hit: count, miss: count, undetermined: count })),
  accuracy: envelope(null, { status: { type: 'string' }, n: nullable(count), value: nullable({ type: 'number', minimum: 0, maximum: 1 }) }),
  conclusion: { type: 'string' }, issues: { type: 'array', items: envelope(null, {
    code: { type: 'string', minLength: 1 }, reasonCode: { enum: adoptionRetryReasonCodes }, exceptionClass: { enum: adoptionRetryExceptionClasses },
  }, ['code']) },
  externalCalls: envelope(null, { finmind: { const: 0 }, other: { const: 0 }, ai: { const: 0 } }),
});
daily.allOf = [{ if: { properties: { reportStatus: { enum: ['complete', 'interrupted'] } } }, then: {
  required: ['inputHashes', 'independentSamples', 'historicalShadow'], properties: { coverage: { type: 'object' }, diagnostics: { type: 'object' }, inputHashes: { type: 'object', minProperties: 1, additionalProperties: sha }, independentSamples: count, historicalShadow: object },
} }];
const failure = envelope('imap.ledger-failure/v1', { asOfDate: date, generatedAt: instant, code: { const: 'ledger_failed' } });
const frozenInput = envelope(null, { judgment: object, judgmentBytes: { type: 'string' }, rubricBytes: { type: 'string' }, evaluationDate: date, runDate: date });
const adoptionSource = envelope(null, { bundleSha256: sha, approvalSha256: sha, approvalDecidedAt: instant, approvalBytes: { type: 'string' }, lineageSha256: { type: 'array', items: sha } });
const schemas = {
  daily, failure,
  adoption: envelope('imap.adoption/v1', { key: sha, adoptedAt: instant, source: adoptionSource, judgmentBytes: { type: 'string' }, rubricBytes: { type: 'string' }, aMeasurementApprovalSha256: nullable(sha), aEligibilityUnknown: { type: 'boolean' } }, ['key', 'adoptedAt', 'source', 'judgmentBytes', 'rubricBytes']),
  'adoption-intent': envelope('imap.adoption-intent/v1', { key: sha, outboxKey: sha, requestedAt: instant, input: frozenInput, repositoryRoot: { type: 'string' }, aMeasurementApprovalSha256: nullable(sha), aEligibilityUnknown: { type: 'boolean' } }),
  'adoption-link': envelope('imap.adoption-link/v1', { predictionId: sha, adoptionSha256: sha, source: object }),
  coverage: envelope('imap.coverage/v1', { adoptionSha256: sha, supersedes: nullable(sha), coverage: { type: 'array', items: envelope(null, { directionId: { type: 'integer', minimum: 1 }, family: { enum: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }, status: { type: 'string', minLength: 1 } }) } }),
  snapshot: envelope(null, { input: object, receipt: object, inputSha256: sha, assembled: object, assembledSha256: sha, manifestSha256: sha, rawHashes: { type: 'array', minItems: 1, items: sha }, receiptSha256: sha, observedAt: instant }),
  'outbox-completed': envelope(null, { outboxKey: sha, adoptionKey: sha }),
  measurement: envelope(null, { sha256: sha, bytes: { type: 'string', minLength: 1 } }),
  'runs/ledger-adoptions': envelope('imap.ledger-adoption-pending/v1', { asOfDate: date, now: instant, input: frozenInput, repositoryRoot: { type: 'string' } }),
  'runs/ledger-failures': { anyOf: [failure, daily] },
  'runs/ledger-module-failure': envelope(null, { asOfDate: date, reportStatus: { const: 'ledger_failed' }, issues: array }),
};
const ajv = new Ajv2020({ strict: false, allErrors: true });
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
ajv.addFormat('date', validDate);
ajv.addFormat('date-time', value => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) && validDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value)));
const validators = new Map();
export function validateEvent(kind, value) {
  if (['prediction', 'reconciliation'].includes(kind)) {
    try { validateSnapshot(kind, value, 'schema_invalid'); } catch { throw new Error('schema_invalid'); }
  } else {
    if (!schemas[kind]) throw new Error('unknown_kind');
    if (!validators.has(kind)) validators.set(kind, ajv.compile(schemas[kind]));
    if (!validators.get(kind)(value)) throw new Error('schema_invalid');
    if (kind === 'measurement') {
      let approval;
      try { approval = JSON.parse(value.bytes); } catch { throw new Error('schema_invalid'); }
      if (sha256(value.bytes) !== value.sha256 || approval.schema !== 'imap.measurement-approval/v1' || approval.role !== 'owner' || approval.status !== 'adopted') throw new Error('schema_invalid');
    }
    if (kind === 'snapshot') {
      try {
        validateSnapshot('market', value.input.market, 'schema_invalid');
        validateSnapshot('filings', value.input.filings, 'schema_invalid');
        validateSnapshot('assembled', value.assembled, 'schema_invalid');
      } catch { throw new Error('schema_invalid'); }
    }
  }
}

/** Scan parsed keys and decoded strings, including JSON embedded in frozen inputs. */
export function assertNonSecret(value) {
  const unsafe = /(?:api[_-]?key|(?:access[_-]?|refresh[_-]?|finmind[_-]?|host[_-]?)?token|private[_-]?key|credential|secret|password|passwd|authorization|cookie|金鑰|密碼|權杖|presenter[_-]?invite)|\.env(?:\b|\.)|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]+|AKIA[A-Z0-9]{16})|\bBearer\s+[A-Za-z0-9._-]+|(?:^|[\/\\])(?:\.ssh|\.aws|\.config\/gcloud)(?:[\/\\]|$)|(?:\/etc\/[^\s"']*(?:\.env|credential|secret)|\/[^\s"']*\.(?:pem|key|p12|pfx))|[A-Za-z]:\\[^\n]*(?:credential|\.ssh|\.env)/i;
  const scanned = new Set();
  const visit = item => {
    if (typeof item === 'string') {
      if (scanned.has(item)) return;
      scanned.add(item);
      let decoded = item;
      for (let i = 0; i < 4; i++) {
        if (unsafe.test(decoded)) throw new Error('secret_pattern');
        // Scan every JSON string token, including values hidden by duplicate object keys.
        // Decoding each token also catches escaped field names such as \u0074oken.
        for (const match of decoded.matchAll(/"(?:[^"\\]|\\.)*"/gs)) {
          try { visit(JSON.parse(match[0])); } catch (error) { if (error.message === 'secret_pattern') throw error; }
        }
        try { const parsed = JSON.parse(decoded); if (parsed && typeof parsed === 'object') visit(parsed); } catch (error) { if (error.message === 'secret_pattern') throw error; }
        try { const next = decodeURIComponent(decoded); if (next === decoded) break; decoded = next; } catch { break; }
      }
    } else if (item && typeof item === 'object') for (const [key, child] of Object.entries(item)) { visit(key); visit(child); }
  };
  visit(value);
}
