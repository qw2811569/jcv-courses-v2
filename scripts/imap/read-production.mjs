#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
export function readProduction(command) {
  if (!/^(latest|status|release 202\d{5}-\d{4}-[a-f0-9]{8}|packet 202\d{5}-\d{4}-[a-f0-9]{8})$/.test(command)) throw Error('READER_COMMAND_INVALID');
  const result = spawnSync('ssh', ['-F', '/dev/null', '-i', join(homedir(), '.ssh/jcv-imap-reader'), '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', '-o', 'HostKeyAlias=compute.6713727124463636319', '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UserKnownHostsFile=' + join(homedir(), '.ssh/google_compute_known_hosts'), '-o', 'ClearAllForwardings=yes', 'jcv-imap-reader@34.80.207.76', command], { timeout: 20000, maxBuffer: 5 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw Error('READER_UNAVAILABLE');
  return result.stdout;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.stdout.write(readProduction(process.argv[2])); } catch { console.error('READER_UNAVAILABLE'); process.exitCode = 2; }
}
