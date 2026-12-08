import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
// Installed entrypoint: no direct publisher filesystem access, sender disabled.
import { productionMonitor } from './production-monitor.mjs';
import { createReaderClient } from './monitor-reader.mjs';
export function isolatedOptions(args) {
  if (!Array.isArray(args) || args.some(a => !['--enable-live-socket', '--deployment-approved'].includes(a)) || new Set(args).size !== args.length || (args.length !== 0 && args.length !== 2)) throw Error('MONITOR_ARGUMENT_INVALID');
  return { mode: args.length ? 'live' : 'disabled', deploymentApproved: args.length === 2 };
}
if (isMainModule(import.meta.url)) {
  try {
    const options = isolatedOptions(process.argv.slice(2));
    const result = await productionMonitor({ ...options, reader: createReaderClient() });
    console.log(JSON.stringify(result));
    if (result.notificationPending) process.exitCode = 2;
  } catch { console.error('MONITOR_FAILED'); process.exitCode = 1; }
}
