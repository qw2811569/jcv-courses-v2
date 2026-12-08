// 跨檔一致性測試：public-links.json ↔ site-config.json ↔ outer-routes.json ↔ links.py，
// 以及 live-edit/runtime.json、builder.py、live_root.py、LIVE-GUIDE.md 的 SSD 對齊與文字校正。
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {CODE_ROOT, SITE_DIR} from '../config.mjs';
import {PYTHON, site} from './helpers.mjs';

const CONTENT_DIR = path.join(CODE_ROOT, 'scripts/course-live/content');
const POLICY = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'public-links.json'), 'utf8'));

test('public-links.json aligns strictly with site-config.json and outer-routes.json', () => {
  assert.equal(POLICY.origin, site.publicOrigin);
  assert.deepEqual(POLICY.legacy_hosts, site.legacyHosts);

  const publicSet = new Set(POLICY.public_paths);
  const loginSet = new Set(POLICY.login_paths);
  const approvedSet = new Set([...publicSet, ...loginSet]);

  assert.equal(publicSet.size, POLICY.public_paths.length, 'public_paths must have no duplicates');
  assert.equal(loginSet.size, POLICY.login_paths.length, 'login_paths must have no duplicates');

  // 1. 每一條 public_paths 必須是 ASCII、存在於 site-config.json（access=public）、且存在於外層 outerPublic，且非主持頁
  for (const route of POLICY.public_paths) {
    assert.match(route, /^[\x21-\x7e]+$/, `public_paths must be ASCII: ${route}`);
    const entry = site.routes.get(`GET ${route}`);
    assert.ok(entry, `public_paths missing in site-config.json: ${route}`);
    assert.equal(entry.access, 'public', `public_paths must be public in site-config.json: ${route}`);
    assert.ok(site.outerPublic.has(`GET ${route}`), `public_paths missing in outer-routes.json public: ${route}`);
    assert.ok(!/host\.html$|pen-game-control/.test(route), `host/control route must not be in public_paths: ${route}`);
  }

  // 2. site-config.json 的 course-public 中，只要外層開放 public，都必須收進 public_paths
  for (const entry of site.publish['course-public']) {
    if (entry.access === 'public' && site.outerPublic.has(`GET ${entry.path}`)) {
      assert.ok(publicSet.has(entry.path), `approved public course entry missing from public-links.json: ${entry.path}`);
    }
    for (const legacy of entry.legacyPaths ?? []) {
      assert.equal(POLICY.aliases[legacy], entry.path, `legacyPath ${legacy} must alias to ${entry.path}`);
    }
  }

  // 3. 每一條 login_paths 必須在 site-config.json 為 access=login，且不落在 outerPublic
  for (const route of POLICY.login_paths) {
    const entry = site.routes.get(`GET ${route}`);
    assert.ok(entry, `login_paths missing in site-config.json: ${route}`);
    assert.equal(entry.access, 'login', `login_paths must be login in site-config.json: ${route}`);
    assert.ok(!site.outerPublic.has(`GET ${route}`), `login_paths must not be outerPublic: ${route}`);
    assert.ok(site.outerKeys.has(`GET ${route}`), `login_paths missing in outer-routes.json: ${route}`);
  }

  // 4. aliases 目標必須都在核可清單內
  for (const [oldPath, target] of Object.entries(POLICY.aliases)) {
    assert.ok(approvedSet.has(target), `alias ${oldPath} points to unapproved path ${target}`);
    assert.ok(!publicSet.has(oldPath), `legacy alias ${oldPath} must not remain in public_paths`);
  }

  // 5. qr 落點必須是核可公開學生頁，且對應 site-config.json 的 qr 清單
  const siteQrTargets = new Set(Object.values(site.qr));
  for (const [asset, route] of Object.entries(POLICY.qr)) {
    assert.ok(publicSet.has(route), `qr target ${asset} -> ${route} not in public_paths`);
    assert.ok(site.outerPublic.has(`GET ${route}`), `qr target ${asset} -> ${route} not in outerPublic`);
    assert.match(route, /\.html$/);
    assert.ok(!/host\.html$/.test(route));
    assert.ok(siteQrTargets.has(route), `qr target ${asset} -> ${route} missing in site-config.json qr`);
  }

  // 6. 明確禁止已移除的未核准 9/29 頁、舊中文路徑與主持台回到 public_paths / qr
  for (const banned of [
    '/invest-class/materials/after-class-929.html',
    '/invest-class/materials/market-observer-929.html',
    '/invest-class/materials/招生簡章-2026-09-20.pdf',
    '/invest-class/materials/pen-game-control.html',
    '/invest-class/game-929/host.html',
    '/invest-class/game-929/real-v2/host.html',
  ]) {
    assert.ok(!publicSet.has(banned), `banned path present in public_paths: ${banned}`);
    assert.ok(!Object.values(POLICY.qr).includes(banned), `banned path present in qr: ${banned}`);
  }
});

test('links.py normalizes legacy brochure URLs and strips unapproved 929 anchors cleanly', () => {
  const py = String.raw`
import json, sys
sys.path.insert(0, sys.argv[1])
import links
p = links.load_policy()
samples = [
    '<a href="https://34-80-207-76.sslip.io/invest-class/materials/招生簡章-2026-09-20.pdf">簡章</a>',
    '<a href="招生簡章-2026-09-20.pdf">相對簡章</a>',
    '<a href="after-class-929.html" target="_blank" rel="noopener">34-80-207-76.sslip.io/invest-class/materials/after-class-929.html</a>',
    '<a href="https://34-80-207-76.sslip.io/invest-class/materials/market-observer-929.html">觀察器</a>',
]
out = []
for html_in in samples:
    norm, stats = links.normalize_html(html_in, p, '/invest-class/materials/')
    probs = links.check_html(norm, p, '/invest-class/materials/')
    out.append({'norm': norm, 'probs': probs, 'stats': stats})
print(json.dumps(out, ensure_ascii=False))
`;
  const run = spawnSync(PYTHON, ['-c', py, CONTENT_DIR], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const results = JSON.parse(run.stdout);
  for (const r of results) assert.deepEqual(r.probs, [], r.norm);
  assert.ok(results[0].norm.includes('https://mac-mini.taila0e378.ts.net/invest-class/materials/brochure-2026-09-20.pdf'));
  assert.ok(results[1].norm.includes('https://mac-mini.taila0e378.ts.net/invest-class/materials/brochure-2026-09-20.pdf'));
  assert.equal(results[2].norm, '<span>連結待核准</span>');
  assert.ok(results[3].norm.includes('data-link-removed') && !results[3].norm.includes('market-observer-929'));
});

test('runtime.json, builder.py, live_root.py, and LIVE-GUIDE.md align to SSD paths and accurate publish semantics', () => {
  const runtimeJson = JSON.parse(fs.readFileSync(path.join(CODE_ROOT, 'live-edit/runtime.json'), 'utf8'));
  assert.equal(runtimeJson.node, '/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node');
  assert.equal(runtimeJson.scratch, '/Volumes/JCV-Projects/runtime/live-edit/course-site/scratch');
  assert.equal(runtimeJson.playwright_browsers, '/Volumes/JCV-Projects/cache/ms-playwright');

  const py = String.raw`
import importlib.util, json, os, pathlib, sys, tempfile
repo = pathlib.Path(sys.argv[1])
node_exe = sys.argv[2]
def load(name, rel):
    spec = importlib.util.spec_from_file_location(name, str(repo / rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
b = load('b', 'scripts/course-live/content/builder.py')
lr = load('lr', 'scripts/course-live/content/live_root.py')
for k in ('JCV_LIVE_NODE', 'LIVE_EDIT_NODE', 'JCV_LIVE_SCRATCH', 'PLAYWRIGHT_BROWSERS_PATH'):
    os.environ.pop(k, None)
with tempfile.TemporaryDirectory() as td:
    root = pathlib.Path(td)
    (root / 'live-edit').mkdir()
    (root / 'live-edit' / 'runtime.json').write_text(json.dumps({'node': node_exe}), 'utf-8')
    cfg = b.runtime_config(root)
print(json.dumps({
    'builder_cfg': cfg,
    'builder_defaults': [b.DEFAULT_NODE, b.DEFAULT_SCRATCH, b.DEFAULT_PLAYWRIGHT_BROWSERS],
    'live_root_defaults': [lr.DEFAULT_NODE, lr.DEFAULT_SCRATCH, lr.DEFAULT_PLAYWRIGHT_BROWSERS],
}))
`;
  const run = spawnSync(PYTHON, ['-c', py, CODE_ROOT, process.execPath], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  const info = JSON.parse(run.stdout);
  assert.equal(info.builder_cfg.node, process.execPath);
  assert.equal(info.builder_cfg.scratch, runtimeJson.scratch);
  assert.equal(info.builder_cfg.browsers, runtimeJson.playwright_browsers);
  assert.deepEqual(info.builder_defaults, [runtimeJson.node, runtimeJson.scratch, runtimeJson.playwright_browsers]);
  assert.deepEqual(info.builder_defaults, info.live_root_defaults);

  const guide = fs.readFileSync(path.join(CODE_ROOT, 'live-edit/LIVE-GUIDE.md'), 'utf8');
  assert.ok(!guide.includes('遊戲服務重新載入由 `publish` 處理'));
  assert.ok(guide.includes('site-tool.mjs runtime'));
  assert.ok(guide.includes('不會經 `publish` 自動同步到線上服務'));
});
