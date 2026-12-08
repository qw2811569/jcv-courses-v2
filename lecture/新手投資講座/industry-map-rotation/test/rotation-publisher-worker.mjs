// Executed as a real child process by rotation-publisher.test.mjs. TEST ONLY.
import { readFile } from 'node:fs/promises';
import { publish } from '../rotation/publish.mjs';

const [file, stopAt, behavior = 'kill'] = process.argv.slice(2);
const options = JSON.parse(await readFile(file, 'utf8'));
const request = options.admissionRequest;
request.verifyTestAuthority = receipt => receipt.sha256 === request.delegation.sha256;
options.checkpoint = async phase => {
  if (phase !== stopAt) return;
  if (behavior === 'kill') process.kill(process.pid, 'SIGKILL');
  if (behavior === 'hold') {
    process.send({ phase });
    await new Promise(resolve => process.once('message', resolve));
  }
};
try { const result = await publish(options); process.send?.({ result }); }
catch (error) { process.send?.({ code: error.code, message: error.message }); process.exitCode = 1; }
process.disconnect?.();
