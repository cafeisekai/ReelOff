// Video yang gagal dicoba lagi sendiri, dan apa saja yang disiapkan sebelum dibutuhkan.
import assert from 'node:assert/strict';

import { putFirst } from '../../src/data/cloudData.js';
import { retryDelay } from '../../src/features/feed/pemulihan.js';

const run = (message) => {
  const waits = [];
  for (let n = 0, w = retryDelay(0, message); w != null; w = retryDelay(++n, message))
    waits.push(w);
  return waits;
};
assert.deepEqual(run('Source error'), [1000, 2000, 4000, 8000, 15000, 15000]);
assert.deepEqual(run(undefined).length, 6);
assert.deepEqual(run('Response code: 404'), [1000]);
assert.deepEqual(run('Response code: 503').length, 6);
assert.deepEqual(run('MediaCodecVideoRenderer error'), [1000]);

assert.deepEqual(putFirst(['a', 'b', 'c'], 'c'), ['c', 'a', 'b']);
assert.deepEqual(putFirst(['a', 'b'], 'x'), ['a', 'b']);
assert.deepEqual(putFirst(['a', 'b'], null), ['a', 'b']);
