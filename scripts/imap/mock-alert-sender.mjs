#!/usr/bin/env node
// Matches the P3 CLI contract; never contacts Telegram or reads credentials.
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2); const get = flag => args[args.indexOf(flag) + 1];
const mode = process.env.IMAP_MOCK_SENDER_MODE ?? 'sent';
if (args.includes('--check')) console.log(JSON.stringify({ status: 'disabled', mock: true }));
else if (!args.includes('--event-id') || !args.includes('--text-file')) process.exitCode = 2;
else {
  readFileSync(get('--text-file'));
  if (mode === 'timeout') setTimeout(() => {}, 60000);
  else if (mode === 'failure') { console.log(JSON.stringify({ status: 'error', mock: true })); process.exitCode = 2; }
  else console.log(JSON.stringify({ status: args.includes('--dry-run') ? 'disabled' : mode, mock: true, eventId: get('--event-id') }));
}
