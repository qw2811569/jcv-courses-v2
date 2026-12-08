// 產生 launchd LaunchAgent plist（純文字，不含秘密）。HA 安裝到 ~/Library/LaunchAgents 後用 launchctl bootstrap。
import path from 'node:path';
import {CODE_ROOT, servicePort} from './config.mjs';

export const LABEL_PREFIX = 'tw.jcv.course-site';
export const UNITS = ['gateway', 'game-929', 'game-929-v2', 'pen-game', 'presenter-sync'];

const xml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function logsDir(install) { return install.logsDir ?? path.join(path.dirname(install.stateRoot), 'logs'); }

export function renderPlist(unit, site, install, configFile) {
  if (!UNITS.includes(unit)) throw Error(`unknown unit ${unit}`);
  const code = install.codeRoot ?? CODE_ROOT;
  const script = path.join(code, 'scripts/course-live/site', unit === 'gateway' ? 'gateway.mjs' : 'services.mjs');
  const args = [install.node, script, ...(unit === 'gateway' ? [] : [unit]), '--config', configFile];
  const label = `${LABEL_PREFIX}.${unit}`;
  const log = path.join(logsDir(install), `${unit}.log`);
  servicePort(site, install, unit); // 埠設定錯就不產生
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${xml(label)}</string>
  <key>ProgramArguments</key>
  <array>
${args.map(value => `    <string>${xml(value)}</string>`).join('\n')}
  </array>
  <key>WorkingDirectory</key><string>${xml(install.stateRoot)}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/usr/bin:/bin</string>
    <key>LANG</key><string>en_US.UTF-8</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>ProcessType</key><string>Background</string>
  <key>Umask</key><integer>63</integer>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict>
</plist>
`;
}
