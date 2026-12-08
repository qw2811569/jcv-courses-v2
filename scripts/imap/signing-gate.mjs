#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';

const q7Schema = 'imap.rotation-carry-binding-signing-draft/v1';
const annualSchema = 'imap.filing-carry-policy/v2';
const q7PendingConsumers = '/engineering/pendingConsumers';
const q7R9Checklist = '/r9Missing';
const q7AcceptanceFields = ['/acceptance/hostChecks', '/acceptance/ci', '/acceptance/review'];
const q7R9RequiredItems = [
  '真池與 policy exact bytes、本人原件及正式委任',
  '逐股完整研究、獨立 review、有效期及必要 peer',
  'seed、初始 state、baseline、生效日／市場',
  '逐股法定依據／例外與 calendar',
  '資料來源與 request/cost 額度授權',
  'R5 from/to、U5-U8 完整工程／consumer／回退清單',
  '60 日暖身與固定 20 日真影子、分母／缺件／失敗恢復',
  'OPS-11 等價確認及帳本／備份讀回',
  '最終本人 R9 exact 簽核；原 2027 採用／O1-O6／部署啟用',
];

// Only the documented signing-time field itself is exempt. Child fields in a
// partially populated scope or evidence reference still have to be complete.
const signingFields = {
  q7: new Set(['/decision/approvalReceiptRef']),
  annual: new Set([
    '/selectedOption', '/signedScope', '/scopeSha256',
    '/ruling/ownerRuling', '/ruling/ownerWords', '/ruling/decidedAt', '/ruling/ownerEvidenceRef',
  ]),
  other: new Set(),
};

// These prefixes follow the accompanying Markdown tables. Array indices in
// the Q7-B targets are represented by * for matching only.
const providers = {
  q7: {
    RS: [
      '/targets/*/researchRef', '/targets/*/reviewRefs',
      '/targets/*/expectedQuarter', '/targets/*/carriedFromQuarter',
      '/targets/*/legalWindow/companyCategory', '/targets/*/legalWindow/exception',
      '/targets/*/legalWindow/officialRuleRef', '/targets/*/legalWindow/statutoryDeadlineDate',
    ],
    OPS: [
      '/parentRefs/calendar', '/targets/*/legalWindow/calendarRef',
      '/targets/*/legalWindow/oldAEventRegisterRef', '/targets/*/legalWindow/oldARef',
    ],
    P4: [
      '/decision/schema', '/decision/version', '/decision/purpose', '/decision/manifestRef',
      '/parentRefs/selection', '/parentRefs/state', '/parentRefs/baseline', '/parentRefs/implementation',
      '/targets/*/bundleId', '/targets/*/judgmentRef', '/targets/*/selectionRef',
      '/targets/*/source/bundleId', '/targets/*/source/judgmentRef',
      '/targets/*/legalWindow/originalFrom', '/targets/*/legalWindow/originalUntil',
      '/targets/*/legalWindow/effectiveFrom', '/targets/*/legalWindow/effectiveUntil', '/engineering',
    ],
  },
  annual: {
    RS: [
      '/evidence/article36ArchiveRef', '/evidence/capitalBasisDate',
      '/evidence/capitalBasisRuleRef', '/evidence/representatives',
    ],
    OPS: ['/evidence/administrativeCalendar', '/evidence/priorAvailabilityRef'],
    P4: [
      '/activation/validFrom', '/activation/validUntil',
      '/activation/implementationSha256', '/activation/decisionSha256',
    ],
  },
  other: {},
};

// The ownership table above also names required fields. Add required fields
// whose owner is unresolved. The versioned Markdown tables define both lists.
const additionalRequired = {
  q7: [
    '/decision/ownerRef', '/decision/availableAt', '/decision/validFrom', '/decision/validUntil', '/decision/r9Ref',
    '/parentRefs/policy', '/parentRefs/pool', '/parentRefs/delegation', '/parentRefs/seed',
    '/targets/*/parentDelegationRef', '/targets/*/legalWindow/status',
    '/targets/*/source/acceptedFullRef', '/targets/*/source/packetRef', '/targets/*/source/filingsRef',
    '/targets/*/source/rawSources', '/targets/*/source/date', '/targets/*/source/quarter',
    '/engineering/status', '/engineering/files', '/engineering/closureSha256',
    '/r9Missing/*/item', '/r9Missing/*/status', ...q7AcceptanceFields,
  ],
  annual: [
    '/renewal/renewalAdoptionRef', '/renewal/bundleSha256', '/renewal/judgmentSha256',
    '/activation/proposalSha256', '/activation/verificationRef',
  ],
  other: [],
};

function requiredChildrenFor(paths) {
  const children = new Map();
  for (const path of paths) {
    let parent = '';
    for (const key of path.slice(1).split('/')) {
      if (!children.has(parent)) children.set(parent, new Set());
      children.get(parent).add(key);
      parent += '/' + key;
    }
  }
  return children;
}

const requiredChildren = Object.fromEntries(Object.entries(providers).map(([family, mappings]) => [
  family, requiredChildrenFor([...Object.values(mappings).flat(), ...additionalRequired[family]]),
]));

const r9Providers = new Map([
  ['RS', 'RS'],
  ['後續工程切片', 'P4'],
  ['U7／維運', 'OPS'],
]);

function ownerFor(family, field, parent) {
  if (signingFields[family].has(field)) return '本人';
  if (family === 'q7' && field === '/r9Missing/*/status') {
    return r9Providers.get(parent?.provider) ?? 'unknown';
  }
  for (const [owner, prefixes] of Object.entries(providers[family])) {
    if (prefixes.some(prefix => field === prefix || field.startsWith(prefix + '/'))) return owner;
  }
  return 'unknown';
}

function pointerSegment(key) {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

function isPending(value, family, field) {
  if (/^pending(?:[.!?]?$|[\s:_-])/i.test(value)) return true;
  const describesStatus = field.endsWith('/status')
    || (family === 'q7' && q7AcceptanceFields.includes(field))
    || (family === 'annual' && field === '/activation/verificationRef');
  return describesStatus && /\s+pending[.!?]?$/i.test(value)
    && !/\b(?:not|nothing|none|no longer)\s+pending[.!?]?$/i.test(value);
}

function findEmptyFields(draft) {
  const family = draft.schema === q7Schema ? 'q7'
    : draft.proposedRuntimeSchema === annualSchema ? 'annual' : 'other';
  const fields = [];

  function report(pointer, field, section, reason, parent, missingItems) {
    const owner = ownerFor(family, field, parent);
    const emptyField = { pointer, owner, section, reason, blocksSigning: owner !== '本人' };
    if (missingItems?.length) emptyField.missingItems = missingItems;
    fields.push(emptyField);
  }

  function visit(value, pointer, field, section, parent) {
    const isArray = Array.isArray(value);
    const entries = value !== null && typeof value === 'object' ? Object.entries(value) : null;
    const required = requiredChildren[family].get(field);
    const expectsArray = required?.has('*');
    let reason;
    let missingItems;
    if (value === null) reason = 'null';
    else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) reason = 'blank';
      else if (isPending(trimmed, family, field)) reason = 'pending';
    } else if (family === 'q7' && isArray && field === q7PendingConsumers) {
      if (entries.length) reason = 'pending';
    } else if (family === 'q7' && isArray && field === q7R9Checklist) {
      const present = new Set(value.map(row => row?.item));
      missingItems = q7R9RequiredItems.filter(item => !present.has(item));
      if (missingItems.length) reason = 'missing_checklist_items';
    } else if (entries?.length === 0) {
      reason = isArray ? 'empty_array' : 'empty_object';
    }

    if (!reason && required && (!entries || isArray !== expectsArray)) {
      reason = expectsArray ? 'expected_array' : 'expected_object';
    }
    if (reason) report(pointer, field, section, reason, parent, missingItems);

    for (const [key, child] of entries ?? []) {
      const segment = pointerSegment(key);
      visit(child, pointer + '/' + segment, field + '/' + (isArray ? '*' : segment),
        pointer === '' ? key : section, value);
    }
    if (required && !reason && !expectsArray) {
      for (const key of required) {
        if (!Object.hasOwn(value, key)) {
          report(pointer + '/' + key, field + '/' + key, pointer === '' ? key : section, 'missing', value);
        }
      }
    }
  }

  visit(draft, '', '', null, null);
  return fields;
}

function unavailable(path, sha256, issue) {
  return { path, sha256, emptyCount: null, blockingCount: null, emptyFields: [], conclusion: 'UNAVAILABLE', issue };
}

function inspectDraft(path, stage) {
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch {
    return unavailable(path, null, 'UNREADABLE');
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  let draft;
  try {
    draft = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return unavailable(path, sha256, 'INVALID_JSON');
  }
  if (draft === null || typeof draft !== 'object' || Array.isArray(draft)) {
    return unavailable(path, sha256, 'EXPECTED_OBJECT');
  }
  const emptyFields = findEmptyFields(draft);
  const blockingCount = emptyFields.filter(field => field.blocksSigning).length;
  const conclusion = stage === 'draft' ? 'REPORT' : blockingCount ? 'BLOCKED' : 'PASS';
  return { path, sha256, emptyCount: emptyFields.length, blockingCount, emptyFields, conclusion };
}

export function runSigningGate(argv) {
  let args;
  try {
    args = parseArgs({
      args: argv,
      options: { stage: { type: 'string', default: 'draft' } },
      allowPositionals: true,
    });
    if (!['draft', 'sign'].includes(args.values.stage) || args.positionals.length === 0) throw Error();
  } catch {
    return {
      status: 2,
      stdout: '',
      stderr: 'Usage: node scripts/imap/signing-gate.mjs [--stage draft|sign] <draft.json> [<draft.json> ...]\n',
    };
  }
  const stage = args.values.stage;
  const drafts = args.positionals.map(path => inspectDraft(path, stage));
  const blocked = stage === 'sign' && drafts.some(draft => draft.conclusion !== 'PASS');
  const conclusion = stage === 'draft' ? 'REPORT' : blocked ? 'BLOCKED' : 'PASS';
  const receipt = { schema: 'imap.signing-gate-receipt/v1', stage, conclusion, drafts };
  return { status: blocked ? 1 : 0, stdout: JSON.stringify(receipt, null, 2) + '\n', stderr: '' };
}

if (isMainModule(import.meta.url)) {
  const { status, stdout, stderr } = runSigningGate(process.argv.slice(2));
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  process.exitCode = status;
}
