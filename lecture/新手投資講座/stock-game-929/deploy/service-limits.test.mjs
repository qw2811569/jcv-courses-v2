import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('stock-game services check for server.mjs and limit repeated starts', () => {
  for (const file of ['game-929.service', 'game-929-v2.service']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    let section;
    const limits = new Map();
    const preStarts = [];
    let execStart;
    for (const rawLine of source.split(/\r?\n/)) {
      const line = rawLine.trim();
      const heading = line.match(/^\[([^\]]+)\]$/);
      if (heading) {
        section = heading[1];
        continue;
      }
      const setting = line.match(/^(\w+)\s*=\s*(.*)$/);
      if (!setting) continue;
      const [, key, value] = setting;
      if (section === 'Unit') {
        limits.set(key === 'StartLimitInterval' ? 'StartLimitIntervalSec' : key, value);
      } else if (section === 'Service' && key === 'ExecStartPre') {
        if (value) preStarts.push(value);
        else preStarts.length = 0;
      } else if (section === 'Service' && key === 'ExecStart') {
        execStart = value;
      }
    }
    assert.equal(limits.get('StartLimitIntervalSec'), '300', `${file}: StartLimitIntervalSec`);
    assert.equal(limits.get('StartLimitBurst'), '5', `${file}: StartLimitBurst`);
    const entrypoint = execStart?.match(/^\/usr\/bin\/node\s+(\/\S+\/server\.mjs)$/)?.[1];
    assert.ok(entrypoint, `${file}: ExecStart must point to server.mjs`);
    assert.ok(
      preStarts.includes(`/usr/bin/test -f ${entrypoint}`),
      `${file}: ExecStartPre must check the ExecStart path without a '-' prefix`,
    );
  }
});
