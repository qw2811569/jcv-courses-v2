// JC-124: login-protected industry map served from ONE explicitly approved, immutable release copy.
// Synthetic releases, fake credentials, isolated ports. Optional second layer: the real Ops public_router.py
// at a pinned SHA (JC124_OPS_REPO + JC124_OPS_SHA), read out with `git show` (the Ops repo is never modified).
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {CODE_ROOT, SITE_DIR, loadSiteConfig} from '../config.mjs';
import {addCredential, credentialsPath} from '../credentials.mjs';
import {createGateway} from '../gateway.mjs';
import {approve, verify, studentFiles, APPROVAL_SCHEMA} from '../map-approve.mjs';
import {basic, close, freePort, makeRoots, request, site} from './helpers.mjs';

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const MAP = ['/industry-map/', '/industry-map/index.html', '/industry-map/status.json', '/industry-map/data/stocks.json', '/industry-map/assets/fonts/InterVariable.woff2', '/industry-map/assets/fonts/OFL.txt'];

/** A producer-shaped site tree: releases/<id>/{index.html,data/stocks.json,fonts,packet.json,release.json} + status.json. */
function producerSite(base, releaseId, {tradeDate = '2026-10-08'} = {}) {
  const site = path.join(base, 'producer-site'); const dir = path.join(site, 'releases', releaseId);
  const files = {
    'index.html': Buffer.from(`<!doctype html><title>合成產業地圖 ${releaseId}</title><script>fetch('data/stocks.json')</script>`),
    'data/stocks.json': Buffer.from(JSON.stringify({tradeDate, stocks: [{code: '9999', name: '合成'}]})),
    'assets/fonts/InterVariable.woff2': crypto.randomBytes(64),
    'assets/fonts/OFL.txt': Buffer.from('synthetic font licence'),
    'packet.json': Buffer.from(JSON.stringify({releaseId, private: 'not-for-students'})),
  };
  for (const [f, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), b); }
  const release = {schema: 'imap.public-release/v1', releaseId, marketTradeDate: tradeDate, fullMarketTradeDate: tradeDate, scope: 'full',
    files: Object.fromEntries(Object.entries(files).map(([f, b]) => [f, {bytes: b.length, sha256: sha(b)}]))};
  const releaseBytes = Buffer.from(JSON.stringify(release));
  fs.writeFileSync(path.join(dir, 'release.json'), releaseBytes);
  fs.writeFileSync(path.join(site, 'status.json'), JSON.stringify({schema: 'imap.status/v1', status: 'normal', activeReleaseId: releaseId, nextExpectedAt: '2026-10-12T19:30:00+08:00'}));
  return {site, dir: fs.realpathSync(dir), files, releaseBytes, statusFile: path.join(site, 'status.json')};
}
function approval(base, name, value) { const f = path.join(base, name); fs.writeFileSync(f, JSON.stringify(value)); return f; }
const good = (p, id) => ({schema: APPROVAL_SCHEMA, scope: 'industry-map-login', releaseId: id, releaseJsonSha256: sha(p.releaseBytes), approvedBy: 'synthetic-approver', decidedAt: '2026-10-10T11:00:00+08:00'});

test('current route list lacked data/stocks.json (original failure); fixed list serves only the student file set', () => {
  const baseCfg = spawnSync('git', ['-C', CODE_ROOT, 'show', 'f942faaa18e82f0306faf62e304ac0c044192e74:scripts/course-live/site/site-config.json'], {encoding: 'utf8'});
  if (baseCfg.status === 0) assert.ok(!Object.hasOwn(JSON.parse(baseCfg.stdout).map.files, '/industry-map/data/stocks.json'), 'base f942faaa had no stocks route');
  assert.equal(site.routes.get('GET /industry-map/data/stocks.json')?.access, 'login');
  assert.equal(site.routes.get('HEAD /industry-map/data/stocks.json')?.realm, 'industry-map');
  for (const f of ['packet.json', 'release.json']) assert.ok(!site.routes.has(`GET /industry-map/${f}`), f);
  assert.deepEqual(studentFiles(), ['assets/fonts/InterVariable.woff2', 'assets/fonts/OFL.txt', 'data/stocks.json', 'index.html', 'status.json']);
  // The live outer default stays closed.
  const outer = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'outer-routes.json'), 'utf8')).routes.find(r => r.id === 'industry-map');
  assert.equal(outer.access, 'closed'); assert.deepEqual(outer.paths, ['/industry-map/']);
  // The opt-in sample: app (Authorization passes to P4), exact student paths only, and every path exists in the inner table.
  const sample = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'outer-routes.industry-map-login.sample.json'), 'utf8')).route;
  assert.equal(sample.access, 'app'); assert.deepEqual(sample.paths, MAP);
  for (const p of sample.paths) for (const m of sample.methods) assert.equal(site.routes.get(`${m} ${p}`)?.access, 'login', `${m} ${p}`);
});

test('approval copies one exact release; wrong version, missing file, tamper, status drift or no approval are refused and keep the old copy', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jc124-map-')));
  try {
    const dest = path.join(base, 'map-approved'); fs.mkdirSync(dest);
    const id = '20261010-1000-aa4ee3a5'; const p = producerSite(base, id);
    const r = approve({releaseDir: p.dir, statusFile: p.statusFile, approvalFile: approval(base, 'ok.json', good(p, id)), destRoot: dest});
    assert.equal(r.mapRoot, path.join(dest, id)); assert.deepEqual(Object.keys(r.files).sort(), studentFiles());
    assert.ok(!fs.existsSync(path.join(dest, id, 'packet.json')) && !fs.existsSync(path.join(dest, id, 'release.json')));
    assert.deepEqual(verify(r.mapRoot), {ok: true, releaseId: id, mapRoot: r.mapRoot});
    const before = fs.readFileSync(path.join(r.mapRoot, 'data/stocks.json'));
    const refuse = (code, args) => assert.throws(() => approve({releaseDir: p.dir, statusFile: p.statusFile, destRoot: dest, ...args}), e => e.code === code, code);
    refuse('MAP_DEST_EXISTS', {approvalFile: approval(base, 'again.json', good(p, id))});
    refuse('MAP_APPROVAL_VERSION', {approvalFile: approval(base, 'v.json', {...good(p, id), releaseId: '20261009-1830-12345678'})});
    refuse('MAP_APPROVAL_VERSION', {approvalFile: approval(base, 'h.json', {...good(p, id), releaseJsonSha256: 'f'.repeat(64)})});
    refuse('MAP_APPROVAL', {approvalFile: path.join(base, 'none.json')});
    refuse('MAP_APPROVAL', {approvalFile: approval(base, 'anon.json', {...good(p, id), approvedBy: ''})});
    // A second release: missing file / tamper / status drift are all refused before anything is copied.
    const id2 = '20261012-1830-bbbbbbbb'; const base2 = path.join(base, 'b'); fs.mkdirSync(base2); const q = producerSite(base2, id2);
    fs.writeFileSync(q.statusFile, JSON.stringify({activeReleaseId: id}));
    assert.throws(() => approve({releaseDir: q.dir, statusFile: q.statusFile, approvalFile: approval(base, 'q.json', good(q, id2)), destRoot: dest}), e => e.code === 'MAP_STATUS');
    fs.writeFileSync(q.statusFile, JSON.stringify({activeReleaseId: id2}));
    fs.appendFileSync(path.join(q.dir, 'data/stocks.json'), ' ');
    assert.throws(() => approve({releaseDir: q.dir, statusFile: q.statusFile, approvalFile: approval(base, 'q2.json', good(q, id2)), destRoot: dest}), e => e.code === 'MAP_MANIFEST');
    fs.rmSync(path.join(q.dir, 'data/stocks.json'));
    assert.throws(() => approve({releaseDir: q.dir, statusFile: q.statusFile, approvalFile: approval(base, 'q3.json', good(q, id2)), destRoot: dest}), e => e.code === 'MAP_MANIFEST');
    // Addressing via a mutable `current` symlink is refused.
    fs.symlinkSync(`releases/${id}`, path.join(p.site, 'current'));
    assert.throws(() => approve({releaseDir: path.join(p.site, 'current'), statusFile: p.statusFile, approvalFile: approval(base, 'c.json', good(p, id)), destRoot: dest}), e => e.code === 'MAP_RELEASE');
    assert.deepEqual(fs.readdirSync(dest).sort(), [id, `${id}.receipt.json`], 'no partial or staging copies left');
    assert.ok(fs.readFileSync(path.join(r.mapRoot, 'data/stocks.json')).equals(before), 'old approved copy untouched');
  } finally { fs.chmodSync(base, 0o755); spawnSync('chmod', ['-R', 'u+w', base]); fs.rmSync(base, {recursive: true, force: true}); }
});

test('M1: copies exactly the verified bytes; a failure at any step leaves no servable new copy and keeps the previous one', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jc124-map-m1-')));
  const cleanup = () => { spawnSync('chmod', ['-R', 'u+w', base]); fs.rmSync(base, {recursive: true, force: true}); };
  try {
    const dest = path.join(base, 'map-approved'); fs.mkdirSync(dest);
    const id0 = '20261009-1830-00000000'; const b0 = path.join(base, 'p0'); fs.mkdirSync(b0); const p0 = producerSite(b0, id0);
    const prev = approve({releaseDir: p0.dir, statusFile: p0.statusFile, approvalFile: approval(base, 'a0.json', good(p0, id0)), destRoot: dest});
    const prevHashes = JSON.stringify(prev.files);
    const id = '20261010-1000-aa4ee3a5'; const b1 = path.join(base, 'p1'); fs.mkdirSync(b1); const p = producerSite(b1, id);
    // receipt hashes are the manifest's own hashes (same bytes), not a second read
    const leftovers = () => fs.readdirSync(dest).filter(n => n !== id0 && n !== `${id0}.receipt.json`);
    // (a) source changes after verification: copy still carries the verified bytes
    const r = approve({releaseDir: p.dir, statusFile: p.statusFile, approvalFile: approval(base, 'a1.json', good(p, id)), destRoot: dest},
      {afterWrite: f => { if (f === 'data/stocks.json') fs.writeFileSync(path.join(p.dir, 'data/stocks.json'), 'CHANGED-AFTER-VERIFY'); }});
    assert.equal(r.files['data/stocks.json'].sha256, sha(p.files['data/stocks.json']));
    assert.ok(fs.readFileSync(path.join(r.mapRoot, 'data/stocks.json')).equals(p.files['data/stocks.json']));
    assert.deepEqual(verify(r.mapRoot).ok, true);
    // fresh release for the failure cases
    const id2 = '20261012-1830-cccccccc'; const b2 = path.join(base, 'p2'); fs.mkdirSync(b2); const q = producerSite(b2, id2);
    const run = hooks => () => approve({releaseDir: q.dir, statusFile: q.statusFile, approvalFile: approval(base, 'a2.json', good(q, id2)), destRoot: dest}, hooks);
    // (b) the bytes that landed on disk differ (SSD/write fault): refused, staging removed
    assert.throws(run({afterWrite: (f, staging) => { if (f === 'index.html') { fs.chmodSync(path.join(staging, f), 0o644); fs.writeFileSync(path.join(staging, f), 'torn'); } }}), e => e.code === 'MAP_COPY');
    assert.deepEqual(leftovers().filter(n => n !== id && n !== `${id}.receipt.json`), []);
    // (c) failure before the rename: staging removed, nothing named <id>
    assert.throws(run({beforeRename: () => { throw new Error('synthetic crash before rename'); }}), e => e.code === 'MAP_COPY_FAILED');
    assert.ok(!fs.existsSync(path.join(dest, id2)) && !fs.existsSync(path.join(dest, `${id2}.receipt.json`)));
    // (d) failure after the rename: the new copy is isolated as .failed-*, never left at <id> for HA to point at
    assert.throws(run({afterRename: () => { throw new Error('synthetic crash after rename'); }}), e => e.code === 'MAP_COPY_FAILED');
    assert.ok(!fs.existsSync(path.join(dest, id2)) && !fs.existsSync(path.join(dest, `${id2}.receipt.json`)));
    assert.ok(fs.readdirSync(dest).some(n => n.startsWith(`.failed-${id2}-`)));
    assert.throws(() => verify(path.join(dest, id2)), e => e.code === 'MAP_RECEIPT');
    assert.ok(!fs.readdirSync(dest).some(n => n.startsWith('.staging-')), 'no staging left');
    // previous approved copy untouched throughout
    assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(path.join(dest, `${id0}.receipt.json`))).files), prevHashes);
    assert.deepEqual(verify(prev.mapRoot).ok, true);
  } finally { cleanup(); }
});

async function servedGateway(roots, mapRoot) {
  const install = {...roots.install, mapRoot};
  const gw = createGateway({site, install}); await new Promise(r => gw.listen(roots.ports.gateway, '127.0.0.1', r)); return gw;
}

test('gateway: login required; approved copy served byte-identical; manifest-only files 404; revoke → 503', async () => {
  const roots = await makeRoots();
  const base = roots.base; const dest = path.join(base, 'map-approved'); fs.mkdirSync(dest);
  const id = '20261010-1000-aa4ee3a5'; const p = producerSite(base, id);
  const r = approve({releaseDir: p.dir, statusFile: p.statusFile, approvalFile: approval(base, 'ok.json', good(p, id)), destRoot: dest});
  const pass = crypto.randomBytes(12).toString('base64url');
  addCredential(credentialsPath(roots.install), 'industry-map', 'map', pass, site.realms);
  const auth = {authorization: basic('map', pass)};
  let gw = await servedGateway(roots, r.mapRoot);
  try {
    const g = (route, headers = {}, method = 'GET') => request(roots.ports.gateway, {path: route, headers, method});
    for (const route of MAP) {
      assert.equal((await g(route)).status, 401, route);
      assert.equal((await g(route, {authorization: basic('map', 'wrong-password-x')})).status, 401, route);
      const res = await g(route, auth); assert.equal(res.status, 200, route);
      const file = route === '/industry-map/' ? 'index.html' : route.slice('/industry-map/'.length);
      assert.ok(res.body.equals(fs.readFileSync(path.join(r.mapRoot, file))), route);
      assert.equal((await g(route, auth, 'HEAD')).status, 200, 'HEAD ' + route);
    }
    assert.equal(JSON.parse((await g('/industry-map/status.json', auth)).body).activeReleaseId, id, 'status and page are the same version');
    assert.ok((await g('/industry-map/', auth)).body.includes(id));
    for (const route of ['/industry-map/packet.json', '/industry-map/release.json', '/industry-map/data/', '/industry-map/assets/', '/industry-map/../status.json']) assert.equal((await g(route, auth)).status, 404, route);
    await close(gw);
    gw = await servedGateway(roots, null); // HA revoke: mapRoot=null + gateway restart
    assert.equal((await g('/industry-map/data/stocks.json')).status, 401);
    assert.equal((await g('/industry-map/data/stocks.json', auth)).status, 503);
  } finally { await close(gw); }
});

const OPS_REPO = process.env.JC124_OPS_REPO, OPS_SHA = process.env.JC124_OPS_SHA;
const opsReady = OPS_REPO && /^[0-9a-f]{40}$/.test(OPS_SHA ?? '');
test('two layers with the real Ops router: default closed 404; opt-in sample → anon 401 / login 200; revert → 404', {skip: !opsReady && 'set JC124_OPS_REPO/JC124_OPS_SHA'}, async () => {
  const roots = await makeRoots(); const base = roots.base; const dest = path.join(base, 'map-approved'); fs.mkdirSync(dest);
  const id = '20261010-1000-aa4ee3a5'; const p = producerSite(base, id);
  const r = approve({releaseDir: p.dir, statusFile: p.statusFile, approvalFile: approval(base, 'ok.json', good(p, id)), destRoot: dest});
  const pass = crypto.randomBytes(12).toString('base64url');
  addCredential(credentialsPath(roots.install), 'industry-map', 'map', pass, site.realms);
  const opsDir = path.join(base, 'ops'); fs.mkdirSync(opsDir);
  for (const rel of ['live-edit/public_router.py', 'live-edit/templates/routes.json.example']) {
    const out = spawnSync('git', ['-C', OPS_REPO, 'show', `${OPS_SHA}:${rel}`], {encoding: 'utf8'}); assert.equal(out.status, 0); fs.writeFileSync(path.join(opsDir, path.basename(rel)), out.stdout);
  }
  const template = JSON.parse(fs.readFileSync(path.join(opsDir, 'routes.json.example'), 'utf8'));
  const outer = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'outer-routes.json'), 'utf8')).routes;
  const sample = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'outer-routes.industry-map-login.sample.json'), 'utf8')).route;
  const tokenFile = path.join(roots.dirs.secrets, 'mcp-token'); fs.writeFileSync(tokenFile, crypto.randomBytes(32).toString('base64url'), {mode: 0o600});
  const mcp = template.routes.find(x => x.mcp_endpoint);
  const variants = {
    'p4-outer-default': {...template, mcp_token_file: tokenFile, routes: [mcp, ...outer]},
    'p4-outer+map-sample': {...template, mcp_token_file: tokenFile, routes: [mcp, ...outer.map(x => (x.id === 'industry-map' ? sample : x))]},
  };
  const driver = path.join(base, 'ops-driver.py');
  fs.writeFileSync(driver, `import json,sys\nsys.path.insert(0, ${JSON.stringify(opsDir)})\nimport public_router as pr\ndata=json.load(open(sys.argv[1]))\nsrv=pr.make_server(data, port=int(sys.argv[2]), _test_upstreams={'courses':('127.0.0.1',int(sys.argv[3])),'mcp':('127.0.0.1',int(sys.argv[4]))})\nsrv.serve_forever()\n`);
  const opsPort = await freePort(), mcpPort = await freePort();
  const rows = [];
  const run = async (variant, mapRoot, expect) => {
    const gw = await servedGateway(roots, mapRoot);
    const file = path.join(roots.dirs.etc, `${variant}.json`); fs.writeFileSync(file, JSON.stringify(variants[variant]));
    const child = spawn('python3', [driver, file, String(opsPort), String(roots.ports.gateway), String(mcpPort)], {stdio: 'ignore'});
    try {
      for (let i = 0; i < 100 && !(await request(opsPort, {path: '/invest-class/materials/course-hub.html'}).catch(() => null)); i++) await new Promise(res => setTimeout(res, 100));
      for (const route of [...MAP, '/industry-map/packet.json', '/industry-map/release.json']) {
        for (const [who, headers] of [['anonymous', {}], ['map-login', {authorization: basic('map', pass)}]]) {
          const res = await request(opsPort, {path: route, headers});
          const want = expect(route, who); rows.push({variant, mapRoot: mapRoot ? 'approved-copy' : null, who, route, want, got: res.status});
          assert.equal(res.status, want, `${variant} ${who} ${route}`);
        }
      }
    } finally { child.kill('SIGTERM'); await new Promise(res => child.once('exit', res)); await close(gw); }
  };
  const student = route => MAP.includes(route);
  await run('p4-outer-default', r.mapRoot, () => 404);
  await run('p4-outer+map-sample', r.mapRoot, (route, who) => (!student(route) ? 404 : who === 'anonymous' ? 401 : 200));
  await run('p4-outer-default', r.mapRoot, () => 404); // revoke step 1: outer back to closed first (external 404)
  await run('p4-outer-default', null, () => 404); // revoke step 2: then inner mapRoot=null
  const gitOut = args => spawnSync('git', ['-C', CODE_ROOT, ...args], {encoding: 'utf8'}).stdout.trim();
  if (process.env.JC124_EVIDENCE_FILE) fs.writeFileSync(process.env.JC124_EVIDENCE_FILE, JSON.stringify({opsSha: OPS_SHA, p4Head: gitOut(['rev-parse', 'HEAD']),
    p4SiteTreeDirty: gitOut(['status', '--porcelain', '--', 'scripts/course-live/site']) !== '', releaseId: id, rows}, null, 1));
});
