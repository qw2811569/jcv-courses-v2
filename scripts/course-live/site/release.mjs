// 發布根：releases/<id>/ ＋ current（相對 symlink）。先完整寫好、讀回核對，最後才原子切換；
// 任何一步失敗，current 仍指向上一個可用版本。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
export class SiteError extends Error {
  constructor(code, detail) { super(detail ?? code); this.code = code; }
}

function realDir(dir, create = false) {
  if (create && !fs.existsSync(dir)) fs.mkdirSync(dir, {recursive: true, mode: 0o755});
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new SiteError('root_not_directory', dir);
  return dir;
}

function fsyncDir(dir) { const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }

function writeAtomic(file, bytes, mode = 0o644) {
  const temp = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const fd = fs.openSync(temp, 'wx', mode);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file);
  fsyncDir(path.dirname(file));
}

export function withLock(root, fn) {
  realDir(root);
  const lock = path.join(root, '.lock');
  const take = () => { fs.mkdirSync(lock, {mode: 0o700}); fs.writeFileSync(path.join(lock, 'owner'), String(process.pid)); };
  try { take(); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let owner = NaN;
    try { owner = Number(fs.readFileSync(path.join(lock, 'owner'), 'utf8')); } catch {}
    let alive = false;
    if (Number.isSafeInteger(owner) && owner > 1) { try { process.kill(owner, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; } }
    const age = Date.now() - fs.statSync(lock).mtimeMs;
    // 沒有 owner 檔（mkdir 後立刻當掉）且已超過 10 分鐘，也視為遺留。
    if (alive || (!Number.isSafeInteger(owner) && age < 10 * 60 * 1000)) throw new SiteError('busy');
    // 前一個持有者已不在：搬開保留，不刪。
    fs.renameSync(lock, path.join(root, `.lock.stale-${Date.now()}-${owner}`));
    take();
  }
  try { return fn(); } finally { fs.rmSync(lock, {recursive: true, force: true}); }
}

// 測試用故障注入：在指定步驟丟錯，驗證「回報、正在服務的版本、回退目標」三者一致。正式程式不設。
let faultHook = null;
export function setFaultHook(fn) { faultHook = fn; }
const fault = step => { if (faultHook) faultHook(step); };

const ID_RE = /^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$/;
const JOURNAL = 'switch-journal.json';
const linkId = (root, name) => {
  try {
    const match = /^releases\/([A-Za-z0-9T-]+)$/.exec(fs.readlinkSync(path.join(root, name)));
    return match ? match[1] : null;
  } catch { return null; }
};

// 切換日誌：切換前先落盤；只要它還在，就代表那次切換沒有完成，一律以切換前的狀態為準。
export function readJournal(root) {
  const file = path.join(root, JOURNAL);
  if (!fs.existsSync(file)) return null;
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ok = id => id === null || (typeof id === 'string' && ID_RE.test(id));
    if (value && ok(value.from) && ok(value.previousBefore) && ok(value.to)) return value;
  } catch {}
  return {from: null, previousBefore: null, to: null, corrupt: true};
}

// 對外的「正在服務」與「回退目標」：有未完成日誌時回切換前的值，與失敗回報一致。
export const currentId = root => { const j = readJournal(root); return j ? j.from : linkId(root, 'current'); };
export const previousId = root => { const j = readJournal(root); return j ? j.previousBefore : linkId(root, 'previous'); };
export function servedDir(root) {
  const id = currentId(root);
  if (!id) throw Error('nothing published');
  const dir = path.join(root, 'releases', id);
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('release missing');
  return fs.realpathSync(dir);
}

// 真相：沒有日誌時看兩個 symlink；有日誌時看日誌的切換前值。state.json 只是歷史紀錄。
export function readState(root) {
  let history = [];
  try { history = JSON.parse(fs.readFileSync(path.join(root, 'state.json'), 'utf8')).history ?? []; } catch {}
  return {version: 3, current: currentId(root), previous: previousId(root), pendingSwitch: readJournal(root) !== null, history};
}

export function verifyRelease(root, id) {
  const dir = path.join(root, 'releases', id);
  realDir(dir);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'release.json'), 'utf8'));
  for (const file of manifest.files) {
    const full = path.join(dir, file.path);
    const stat = fs.lstatSync(full);
    if (!stat.isFile() || stat.isSymbolicLink() || sha256(fs.readFileSync(full)) !== file.sha256) throw new SiteError('release_corrupt', file.path);
  }
  return manifest;
}

function setLink(root, name, id, step) {
  const link = path.join(root, name);
  if (id === null) {
    fs.rmSync(link, {force: true});
    fault(`${step}-sync`);
    fsyncDir(root);
    return;
  }
  const temp = path.join(root, `.${name}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.symlinkSync(`releases/${id}`, temp);
    fault(step);
    fs.renameSync(temp, link);
    fault(`${step}-sync`); // 已替換、尚未落盤
    fsyncDir(root);
  } finally { fs.rmSync(temp, {force: true}); }
}

// 把未完成的切換還原成切換前狀態；成功才刪日誌。失敗就留著日誌（對外仍是切換前狀態），下次再試。
export function recover(root) {
  const journal = readJournal(root);
  if (!journal) return true;
  if (journal.corrupt) return false;
  try {
    setLink(root, 'current', journal.from, 'recover-current');
    setLink(root, 'previous', journal.previousBefore, 'recover-previous');
    fault('recover-commit');
    fs.rmSync(path.join(root, JOURNAL));
    fsyncDir(root);
    return true;
  } catch { return false; }
}

// 切換：日誌落盤 → 換 current（含落盤）→ 換 previous（含落盤）→ 刪日誌並落盤（提交點）。
// 提交點之前任何一步失敗：還原並回 switch_failed；還原也失敗回 switch_incomplete，日誌保留，
// 對外（gateway、status、下一次 publish／rollback）一律仍是切換前的版本與回退目標。
function switchTo(root, id, reason) {
  if (!recover(root)) throw new SiteError('switch_incomplete');
  verifyRelease(root, id);
  const before = linkId(root, 'current');
  const previousBefore = linkId(root, 'previous');
  if (before === id) return {id, previous: previousBefore};
  try {
    fault('journal');
    writeAtomic(path.join(root, JOURNAL), JSON.stringify({from: before, previousBefore, to: id, at: new Date().toISOString()}) + '\n');
  } catch {
    fs.rmSync(path.join(root, JOURNAL), {force: true});
    throw new SiteError('switch_failed');
  }
  try {
    setLink(root, 'current', id, 'switch-current');
    if (before) setLink(root, 'previous', before, 'switch-previous');
    fault('commit');
    fs.rmSync(path.join(root, JOURNAL));
    fault('commit-sync');
    fsyncDir(root);
  } catch {
    // 日誌若已在提交點刪掉、但目錄落盤失敗：寫回日誌再還原，不把沒落盤的切換當成功。
    if (!readJournal(root)) {
      try { writeAtomic(path.join(root, JOURNAL), JSON.stringify({from: before, previousBefore, to: id, at: new Date().toISOString()}) + '\n'); } catch { throw new SiteError('switch_incomplete'); }
    }
    throw new SiteError(recover(root) ? 'switch_failed' : 'switch_incomplete');
  }
  // 以下都是事後紀錄／清理：失敗不改變結果，也不影響正在服務的版本與回退目標。
  try {
    fault('history');
    const history = [...readState(root).history, {at: new Date().toISOString(), id, from: before, reason}].slice(-50);
    writeAtomic(path.join(root, 'state.json'), JSON.stringify({version: 3, history}, null, 2) + '\n');
  } catch {}
  return {id, previous: linkId(root, 'previous')};
}

function prune(root, keep) {
  try {
    fault('prune');
    if (readJournal(root)) return;
    const protect = new Set([currentId(root), previousId(root)].filter(Boolean));
    const releases = fs.readdirSync(path.join(root, 'releases')).filter(name => /^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$/.test(name)).sort();
    const victims = releases.slice(0, Math.max(0, releases.length - keep)).filter(name => !protect.has(name));
    for (const name of victims) fs.rmSync(path.join(root, 'releases', name), {recursive: true, force: true});
  } catch {}
}

// files: [{path: 'release-relative/posix', bytes: Buffer}]
export function publishRelease(root, files, meta, {keep = 5, beforeSwitch = null} = {}) {
  return withLock(root, () => {
    realDir(path.join(root, 'releases'), true);
    const staging = path.join(root, `.staging-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
    fs.mkdirSync(staging, {mode: 0o755});
    try {
      const listed = [];
      for (const file of files) {
        const rel = path.posix.normalize(file.path);
        if (rel !== file.path || rel.startsWith('../') || path.posix.isAbsolute(rel) || rel === 'release.json') throw new SiteError('bad_release_path', file.path);
        const full = path.join(staging, rel);
        fs.mkdirSync(path.dirname(full), {recursive: true, mode: 0o755});
        const fd = fs.openSync(full, 'wx', file.mode ?? 0o644);
        try { fs.writeFileSync(fd, file.bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        listed.push({path: rel, bytes: file.bytes.length, sha256: sha256(file.bytes)});
      }
      listed.sort((a, b) => a.path < b.path ? -1 : 1);
      const digest = sha256(JSON.stringify(listed)).slice(0, 12);
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
      const id = `${stamp}-${digest}`;
      const manifest = {schema: 'jcv-course-site-release/1', id, createdAt: new Date().toISOString(), ...meta, files: listed};
      fs.writeFileSync(path.join(staging, 'release.json'), JSON.stringify(manifest, null, 2) + '\n', {mode: 0o644});
      const target = path.join(root, 'releases', id);
      if (fs.existsSync(target)) {
        // 同一秒、同內容重發：沿用已存在且核對無誤的版本。
        verifyRelease(root, id);
      } else {
        fs.renameSync(staging, target);
        fsyncDir(path.join(root, 'releases'));
      }
      if (beforeSwitch) {
        try { beforeSwitch(target, manifest); } catch (error) {
          // 新版不切換；只有它不是 current／previous 時才移走，舊版照常服務。
          if (![currentId(root), previousId(root)].includes(id)) fs.rmSync(target, {recursive: true, force: true});
          throw error;
        }
      }
      const result = switchTo(root, id, meta.reason ?? 'publish');
      prune(root, keep);
      return {...result, manifest};
    } finally {
      try { fault('staging-cleanup'); fs.rmSync(staging, {recursive: true, force: true}); } catch {}
    }
  });
}

export function rollback(root, toId = null, {beforeSwitch = null} = {}) {
  return withLock(root, () => {
    if (!recover(root)) throw new SiteError('switch_incomplete');
    const target = toId ?? previousId(root);
    if (!target || !ID_RE.test(target)) throw new SiteError('no_previous_release');
    verifyRelease(root, target);
    // 執行版回退：先確認舊版能載入現有盤面，不相容就不切換。
    if (beforeSwitch) beforeSwitch(path.join(root, 'releases', target));
    return switchTo(root, target, 'rollback');
  });
}
