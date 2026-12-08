import { openSync, readSync, closeSync } from 'node:fs';
import { GateError } from '../lib/core-data.mjs';

/** Match only this key; discard other lines without decoding or parsing them. */
export function loadFinmindCredential({ envFile = process.env.IMAP_FINMIND_ENV_FILE } = {}) {
  let fd;
  try {
    if (!envFile) throw new Error();
    fd = openSync(envFile, 'r');
    const prefix = Buffer.from('FINMIND_TOKEN='); const byte = Buffer.alloc(1);
    let matched = 0; let skip = false; let selected = false; const value = [];
    while (readSync(fd, byte, 0, 1, null)) {
      const n = byte[0];
      if (selected) { if (n === 10) break; value.push(n); if (value.length > 16384) throw new Error(); }
      else if (n === 10) { matched = 0; skip = false; }
      else if (!skip) { if (n !== prefix[matched]) skip = true; else if (++matched === prefix.length) selected = true; }
    }
    let token = Buffer.from(value).toString('utf8').trim();
    if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) token = token.slice(1, -1);
    if (!selected || !token || /[\s\x00-\x1f]/.test(token)) throw new Error();
    return token;
  } catch { throw new GateError('FINMIND_CREDENTIAL_UNAVAILABLE', 'credential unavailable or invalid'); }
  finally { if (fd !== undefined) closeSync(fd); }
}
/** Never return arbitrary upstream error text. */
export function safeFailure(error) {
  return { status: 'STOP', reasonCode: error instanceof GateError && /^[A-Z0-9_-]+$/.test(error.code) ? error.code : 'IMAP_RUNTIME_ERROR' };
}
