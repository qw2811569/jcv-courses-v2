// TEST/SYNTHETIC browser fixtures. All values are fabricated; no transport.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publisherFixture } from './rotation-publisher-fixtures.mjs';
import { carryBindingFixture } from './carry-binding-fixtures.mjs';
import { assemble } from '../rotation/assemble.mjs';
import { projectPacket } from '../rotation/packet-projector.mjs';
import { memoryReceipt } from '../rotation/state.mjs';
import { rotationLabels, pageRotationFiles } from '../render/page-rotation-adapter.mjs';
import { renderPageRotation } from '../render/page-rotation.mjs';

export const scenarios = ['full', 'partial', 'empty', 'pin', 'pin-invalid', 'carry', 'handover', 'no-priority', 'peer-missing', 'expired'];

export async function pageFixture(t, scenario) {
  let f, request;
  if (scenario === 'carry' || scenario === 'expired') {
    // The existing fixed-scope carry test uses whitelist codes with invented
    // financial values and TEST names; it is not the real R1 candidate pool.
    f = carryBindingFixture(t, { date: scenario === 'expired' ? '2026-11-19' : '2026-11-16' });
    request = scenario === 'carry' ? { ...f.request, verifiedCarry: f.read() } : f.request;
  } else {
    const absent = scenario === 'partial' ? ['9000'] : scenario === 'empty'
      ? Array.from({ length: 20 }, (_, i) => String(9000 + i * 2)) : [];
    f = await publisherFixture(t, { absent, change: fixture => {
      if (scenario === 'peer-missing') {
        const c = fixture.pool.directions[0].candidates[0];
        c.peerDependencies = { status: 'complete', reason: 'TEST peer', contractRef: fixture.evidence, peers: [{
          code: '9301', market: 'TPEx', bvpsRef: fixture.evidence, sameWindowPriceRef: fixture.evidence,
          sourceRefs: [fixture.evidence], validity: c.validity }] };
      }
    } });
    let options = {};
    if (scenario === 'pin' || scenario === 'pin-invalid') {
      const pin = f.saveReceipt(memoryReceipt({ schema: 'imap.rotation-pin/TEST-v1', provenance: 'TEST/SYNTHETIC',
        directionId: 1, code: '9000', action: 'pin', policySha: f.policy.sha256, poolSha: f.pool.sha256,
        startsOn: '2026-11-16', endsOn: '2026-12-11', availableAt: '2026-11-16T10:00:00Z',
        ownerRef: f.evidence, reason: 'TEST PRIVATE OWNER CANARY' }, 'pin'));
      options = { pins: [pin], unavailable: scenario === 'pin-invalid' ? ['9000'] : [] };
    }
    if (scenario === 'no-priority') options.scores = Object.fromEntries(f.pool.value.directions.flatMap(d => d.candidates.map(c => [c.code, '200'])));
    if (scenario === 'peer-missing') options.unavailable = ['9301'];
    const batch = scenario === 'handover'
      ? f.day('2026-11-23', { state: f.week().result.nextState, scores: { '9001': '75' } })
      : f.day(scenario === 'expired' ? '2026-11-19' : '2026-11-16', options);
    request = f.publicationRequest(batch);
  }
  const result = assemble(request), packet = projectPacket(result.assembled);
  const labels = rotationLabels(packet.value, { ...result.admitted, pins: request.engineOptions.pins });
  const html = renderPageRotation(packet.value, { labels });
  return { f, request, result, packet, labels, html,
    files: () => pageRotationFiles(request) };
}

/** Write only local TEST pages. Start a static server separately for Herdr. */
export async function writeBrowserFixtures(directory, t) {
  mkdirSync(directory, { recursive: true });
  const inventory = [];
  for (const scenario of scenarios) {
    const fixture = await pageFixture(t, scenario);
    writeFileSync(join(directory, scenario + '.html'), fixture.html);
    inventory.push({ scenario, date: fixture.packet.value.evaluationDate, coverage: fixture.packet.value.coverage });
  }
  writeFileSync(join(directory, 'inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
  return inventory;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const directory = resolve(process.argv[2] ?? '.tmp/JC-80/pages');
  const cleanup = [];
  try { console.log(JSON.stringify(await writeBrowserFixtures(directory, { after: fn => cleanup.push(fn) }), null, 2)); }
  finally { for (const fn of cleanup.reverse()) await fn(); }
}
