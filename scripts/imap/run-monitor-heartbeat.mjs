import { isMainModule } from '../../lecture/新手投資講座/industry-map/lib/is-main-module.mjs';
// Independent observer: never uses the producer reader or starts the main poll.
import { productionMonitor } from './production-monitor.mjs';
import { isolatedOptions } from './run-monitor-isolated.mjs';

if (isMainModule(import.meta.url)) {
  try {
    const result = await productionMonitor({ ...isolatedOptions(process.argv.slice(2)),
      root: '/var/lib/jcv-imap-monitor-heartbeat', watchHeartbeat: '/var/lib/jcv-imap-monitor' });
    console.log(JSON.stringify(result));
    if (result.notificationPending) process.exitCode = 2;
  } catch { console.error('MONITOR_HEARTBEAT_FAILED'); process.exitCode = 1; }
}
