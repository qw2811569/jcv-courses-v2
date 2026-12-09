#!/usr/bin/env node
// JC-124: render the two producer LaunchAgent plists from a validated config. Writes files only to --out;
// never copies into ~/Library/LaunchAgents and never calls launchctl (HA does that, see README.md).
// Usage: node launchd.mjs --config <abs> --out <abs dir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProducerConfig } from './producer-config.mjs';
import { liveCalendarIntervals, watchdogCalendarIntervals, ledgerCloseCalendarIntervals } from './slots.mjs';

export const LABELS = { live: 'tw.jcv.imap.producer', watchdog: 'tw.jcv.imap.producer-watchdog', 'ledger-close': 'tw.jcv.imap.ledger-close' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function value(v, pad) {
  if (typeof v === 'string') return `${pad}<string>${esc(v)}</string>`;
  if (typeof v === 'boolean') return `${pad}<${v}/>`;
  if (Number.isInteger(v)) return `${pad}<integer>${v}</integer>`;
  if (Array.isArray(v)) return `${pad}<array>\n${v.map(x => value(x, pad + '  ')).join('\n')}\n${pad}</array>`;
  return `${pad}<dict>\n${Object.entries(v).map(([k, x]) => `${pad}  <key>${esc(k)}</key>\n${value(x, pad + '  ')}`).join('\n')}\n${pad}</dict>`;
}
export function plist(obj) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${value(obj, '')}\n</plist>\n`;
}
export function jobs(c, configFile) {
  const entry = path.join(c.codeRoot, 'scripts/imap/macos/production-macos.mjs');
  const job = (mode, intervals) => ({
    Label: LABELS[mode],
    ProgramArguments: [c.node, entry, mode, '--config', configFile],
    WorkingDirectory: c.codeRoot,
    StartCalendarInterval: intervals,
    // No RunAtLoad / KeepAlive / WatchPaths: loading never starts a run; only calendar triggers do,
    // and the launcher refuses stale (wake catch-up) triggers.
    RunAtLoad: false,
    ProcessType: 'Background',
    Umask: 0o077,
    StandardOutPath: path.join(c.logsDir, `${mode}.log`),
    StandardErrorPath: path.join(c.logsDir, `${mode}.log`)
  });
  return { live: job('live', liveCalendarIntervals()), watchdog: job('watchdog', watchdogCalendarIntervals()), 'ledger-close': job('ledger-close', ledgerCloseCalendarIntervals()) };
}
export function render(configFile, outDir, { launcherFile } = {}) {
  const c = loadProducerConfig(configFile, { launcherFile });
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const written = {};
  for (const [mode, job] of Object.entries(jobs(c, configFile))) {
    const file = path.join(outDir, `${job.Label}.plist`);
    fs.writeFileSync(file, plist(job), { mode: 0o644, flag: 'wx' });
    written[mode] = file;
  }
  return written;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const arg = f => process.argv[process.argv.indexOf(f) + 1];
  try { console.log(JSON.stringify(render(arg('--config'), arg('--out'), { launcherFile: fileURLToPath(import.meta.url) }))); }
  catch (error) { console.log(JSON.stringify({ status: 'REFUSED', reasonCode: error.code ?? 'IMAP_MACOS_RENDER', message: error.message })); process.exitCode = 4; }
}
