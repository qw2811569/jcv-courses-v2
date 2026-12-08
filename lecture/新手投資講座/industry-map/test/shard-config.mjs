// Test files whose top-level tests run one after another in one process and dominate `npm run test:imap`.
// Each is split across `count` processes by registration order (test i runs in shard i % count).
// Shard 0 is the original file itself (activated by test/shard-preload.mjs, loaded with `node --import`);
// shards 1..count-1 are `<name>.shard<k>of<count>.test.mjs` wrappers next to it that import the original.
// The union of shards registers exactly the tests the unsharded file registers, none skipped or edited.
export const SHARDED = {
  'industry-map/pipeline/s2-regressions.test.mjs': 4,
  'industry-map-rotation/test/rotation-ledger.test.mjs': 4,
  'industry-map-rotation/test/rotation-run.test.mjs': 4,
  'industry-map-rotation/test/rotation-publisher.test.mjs': 4,
  'industry-map-rotation/test/rotation-restart.test.mjs': 3,
  'industry-map/pipeline/gdata03-prod.test.mjs': 3,
  'industry-map-rotation/test/carry-binding.test.mjs': 3,
  'industry-map-rotation/test/page-rotation.test.mjs': 3,
  'industry-map/render/page-v3.test.mjs': 2,
};
