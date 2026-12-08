import { isMainModule } from '../lib/is-main-module.mjs';
import { canonicalJson } from '../lib/core-data.mjs';
import { defaultLedgerRoot } from './store.mjs';
import { projectLedger } from './projection.mjs';
import { saveProjection, readLocalProjection } from './projection-files.mjs';
import { queryProjection, researchHead } from './query.mjs';

const names = { '--prediction-id': 'predictionId', '--direction-id': 'directionId', '--code': 'code', '--field': 'field', '--bundle-sha256': 'bundleSha256', '--as-of-date': 'asOfDate', '--release-id': 'releaseId', '--limit': 'limit', '--cursor': 'cursor' };
export async function projectionCli(args, { read = readLocalProjection, build = projectLedger, save = saveProjection } = {}) {
  const [command, ...flags] = args;
  const options = {};
  for (let i = 0; i < flags.length; i += 2) {
    const key = names[flags[i]] ?? (command === 'build' && flags[i] === '--ledger-root' ? 'ledgerRoot' : null);
    const value = flags[i + 1];
    if (!key || !value || value.startsWith('--') || Object.hasOwn(options, key)) throw new Error('invalid_cli');
    options[key] = ['directionId', 'limit'].includes(key) ? (/^[0-9]+$/.test(value) ? Number(value) : NaN) : value;
  }
  if (command === 'build') {
    if (!options.asOfDate || Object.keys(options).some(key => !['asOfDate', 'ledgerRoot'].includes(key))) throw new Error('invalid_cli');
    const result = await build({ ledgerRoot: options.ledgerRoot ?? defaultLedgerRoot(), asOfDate: options.asOfDate });
    return save({ result, asOfDate: options.asOfDate });
  }
  if (!['head', 'query'].includes(command) || (command === 'head' && flags.length)) throw new Error('invalid_cli');
  const projection = await read();
  return command === 'head' ? researchHead(projection) : queryProjection(projection, options);
}

if (isMainModule(import.meta.url)) {
  try {
    const result = await projectionCli(process.argv.slice(2));
    console.log(canonicalJson(result));
    if (result.status === 'blocked') process.exitCode = 1;
  } catch {
    console.error(canonicalJson({ status: 'unavailable', blindspots: [{ code: 'projection_blocked' }] }));
    process.exitCode = 1;
  }
}
