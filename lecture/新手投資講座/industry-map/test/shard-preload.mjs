// `node --import` preload for `npm run test:imap`: every SHARDED file, run directly, becomes shard 0 of its split.
import { registerShards } from './shard-register.mjs';
registerShards(() => 0);
