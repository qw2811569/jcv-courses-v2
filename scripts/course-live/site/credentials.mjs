// 登入門帳密檔：只存 PBKDF2-SHA256 雜湊，放 secretsDir（0700）下、檔案 0600；不寫明碼、不印出。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const CREDENTIALS = 'credentials.json';
const ITERATIONS = 210_000;
const USER = /^[A-Za-z0-9._-]{1,32}$/;

export function credentialsPath(install) { return path.join(install.secretsDir, CREDENTIALS); }

export function loadCredentials(file) {
  let stat;
  try { stat = fs.lstatSync(file); } catch { return {version: 1, realms: {}}; }
  if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077) !== 0) throw Error('credentials file must be a regular 0600 file');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.version !== 1 || typeof data.realms !== 'object') throw Error('bad credentials file');
  return data;
}

export function addCredential(file, realm, user, password, realms) {
  if (!Object.hasOwn(realms, realm)) throw Error('unknown realm');
  if (!USER.test(user)) throw Error('user must be 1-32 chars [A-Za-z0-9._-]');
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) throw Error('password must be 12-256 chars');
  const dir = path.dirname(file);
  const dstat = fs.lstatSync(dir);
  if (!dstat.isDirectory() || dstat.isSymbolicLink() || (dstat.mode & 0o077) !== 0) throw Error('secrets dir must be a 0700 directory');
  const data = loadCredentials(file);
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256');
  data.realms[realm] = [...(data.realms[realm] ?? []).filter(entry => entry.user !== user), {user, salt: salt.toString('base64'), iterations: ITERATIONS, hash: hash.toString('base64')}];
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', {mode: 0o600, flag: 'wx'});
  fs.renameSync(temp, file);
}

// 刪一個帳號（例如驗收用的暫時帳號）。不讀出、不印任何雜湊；帳號不存在回 false。
export function removeCredential(file, realm, user, realms) {
  if (!Object.hasOwn(realms, realm)) throw Error('unknown realm');
  if (!USER.test(user ?? '')) throw Error('user must be 1-32 chars [A-Za-z0-9._-]');
  const dstat = fs.lstatSync(path.dirname(file));
  if (!dstat.isDirectory() || dstat.isSymbolicLink() || (dstat.mode & 0o077) !== 0) throw Error('secrets dir must be a 0700 directory');
  const data = loadCredentials(file);
  const before = Object.hasOwn(data.realms, realm) ? data.realms[realm] : [];
  const after = before.filter(entry => entry.user !== user);
  if (after.length === before.length) return false;
  data.realms[realm] = after;
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', {mode: 0o600, flag: 'wx'});
  fs.renameSync(temp, file);
  return true;
}

// 成功驗證結果短暫快取（只存 header 的 SHA-256），避免每個請求都跑 PBKDF2。
// 帳密檔一變（新增／刪帳號）就清空快取，刪掉的帳號立即失效。
// realm 可以是單一字串或陣列（地圖接受多個 realm）：先看所有 realm 的快取，都沒命中才逐一跑 PBKDF2。
export function createVerifier(file, {ttlMs = 10 * 60 * 1000, now = Date.now} = {}) {
  const cache = new Map();
  let stamp = null;
  const fileStamp = () => { try { const st = fs.statSync(file); return `${st.ino}:${st.mtimeMs}:${st.size}`; } catch { return 'missing'; } };
  return (realmOrRealms, header) => {
    const realms = Array.isArray(realmOrRealms) ? realmOrRealms : [realmOrRealms];
    const match = /^Basic ([A-Za-z0-9+/=]{4,512})$/.exec(String(header ?? ''));
    if (!match) return false;
    const current = fileStamp();
    if (current !== stamp) { cache.clear(); stamp = current; }
    const keyOf = realm => crypto.createHash('sha256').update(`${realm}\0${match[1]}`).digest('hex');
    for (const realm of realms) { const hit = cache.get(keyOf(realm)); if (hit && hit > now()) return true; }
    const decoded = Buffer.from(match[1], 'base64').toString('utf8');
    const colon = decoded.indexOf(':');
    if (colon < 1) return false;
    const user = decoded.slice(0, colon), password = decoded.slice(colon + 1);
    let data;
    try { data = loadCredentials(file); } catch { return false; }
    for (const realm of realms) {
      const entry = (Object.hasOwn(data.realms ?? {}, realm) ? data.realms[realm] : []).find(item => item.user === user);
      if (!entry) continue;
      const expected = Buffer.from(entry.hash, 'base64');
      const actual = crypto.pbkdf2Sync(password, Buffer.from(entry.salt, 'base64'), entry.iterations, expected.length, 'sha256');
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) continue;
      if (cache.size > 256) cache.clear();
      cache.set(keyOf(realm), now() + ttlMs);
      return true;
    }
    return false;
  };
}
