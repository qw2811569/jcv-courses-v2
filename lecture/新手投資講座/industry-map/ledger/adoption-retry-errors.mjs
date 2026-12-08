import { GateError } from '../lib/core-data.mjs';

// Only constant classifications leave the catch boundary. Never serialize an
// exception's name/message/code verbatim: parsers and filesystem errors embed input.
const approvalReasons = new Map([
  ['G-ENG-02: approval/reference unavailable or invalid', 'approval_reference_unavailable'],
  ['G-ENG-02: reference hash mismatch', 'approval_reference_hash_mismatch'],
  ['G-ENG-02: missing or ambiguous adopted approval', 'approval_missing_or_ambiguous'],
  ['G-ENG-02: approval outside validity window', 'approval_outside_validity_window'],
  ['G-ENG-02: approval decision after run date', 'approval_decision_after_run_date'],
]);
const messageReasons = new Map([
  ['approval unavailable', 'approval_unavailable'],
  ['lineage invalid', 'lineage_invalid'],
  ['lineage hash mismatch', 'lineage_hash_mismatch'],
  ['ledger record hash mismatch', 'ledger_record_hash_mismatch'],
]);
const filesystemCodes = ['ENOENT', 'EACCES', 'EPERM', 'EEXIST', 'ENOTDIR', 'EISDIR', 'EROFS', 'ENOSPC', 'EDQUOT', 'EIO', 'EMFILE', 'ENFILE', 'ELOOP', 'ENAMETOOLONG'];
export const adoptionRetryReasonCodes = [...approvalReasons.values(), ...messageReasons.values(), ...filesystemCodes,
  'G-ENG-02', 'invalid_json', 'invalid_input', 'invalid_value', 'adoption_retry_failed'];
export const adoptionRetryExceptionClasses = ['GateError', 'SyntaxError', 'TypeError', 'RangeError', 'Error', 'UnknownError'];

export function adoptionRetryError(error) {
  const exceptionClass = error instanceof GateError ? 'GateError' : error instanceof SyntaxError ? 'SyntaxError'
    : error instanceof TypeError ? 'TypeError' : error instanceof RangeError ? 'RangeError' : error instanceof Error ? 'Error' : 'UnknownError';
  let reasonCode = 'adoption_retry_failed';
  if (error instanceof GateError && error.code === 'G-ENG-02') reasonCode = approvalReasons.get(error.message) ?? 'G-ENG-02';
  else if (error instanceof Error) reasonCode = filesystemCodes.includes(error.code) ? error.code : messageReasons.get(error.message)
    ?? ({ SyntaxError: 'invalid_json', TypeError: 'invalid_input', RangeError: 'invalid_value' }[exceptionClass] ?? reasonCode);
  return { reasonCode, exceptionClass };
}
