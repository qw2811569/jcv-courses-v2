// Real process termination/lock fixture. Never accepts real authority.
import { readFile } from 'node:fs/promises';
import { run } from '../rotation/run.mjs';
const [file, phase, behavior = 'kill'] = process.argv.slice(2);
const options = JSON.parse(await readFile(file));
const request = options.admissionRequest;
request.verifyTestAuthority = receipt => receipt.sha256 === request.delegation.sha256;
options.clock = () => options.cutoffAt;
options.checkpoint = async current => {
  if (phase !== current) return;
  if (behavior === 'kill') process.kill(process.pid, 'SIGKILL');
  process.send?.({ phase });
  await new Promise(resolve => process.once('message', resolve));
};
try { process.send?.({ result: await run(options) }); }
catch (error) { process.send?.({ code: error.code }); process.exitCode = 1; }
process.disconnect?.();
