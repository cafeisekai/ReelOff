import assert from 'node:assert/strict';

import {
  chipTop,
  creatorTarget,
  fitTags,
  seekTarget,
  videoRect,
} from '../../src/features/feed/feedMath.js';

// Video 16:9 di halaman 412 x 800: tinggi 231,75, di tengah.
const rect = videoRect(412, 800, 1920, 1080);
assert.equal(rect.width, 412);
assert.equal(rect.top + rect.height / 2, 400);
assert.equal(videoRect(412, 800, 0, 0), null);

const base = { pageW: 412, pageH: 800, videoW: 1920, videoH: 1080, chipHeight: 36 };
// 12 di bawah tepi video.
assert.equal(chipTop({ ...base, captionTop: 700 }), rect.top + rect.height + 12);
// Bertabrakan dengan keterangan: naik sampai tepat di atasnya.
assert.equal(chipTop({ ...base, captionTop: 540 }), 504);
assert.equal(chipTop({ ...base, captionTop: null }), rect.top + rect.height + 12);
assert.equal(chipTop({ ...base, videoW: 1080, videoH: 1920, captionTop: 700 }), null);
assert.equal(chipTop({ ...base, videoW: 600, videoH: 600, captionTop: 700 }), null);

assert.equal(fitTags([50, 50, 50], 200, 80, 8), 3);
assert.equal(fitTags([50, 50, 50, 50], 200, 80, 8), 2);
assert.equal(fitTags([500, 50], 200, 80, 8), 1);
assert.equal(fitTags([], 200, 80, 8), 0);

assert.deepEqual(creatorTarget({ source: 'cloud', creators: [] }), {
  screen: 'creator',
  params: { id: null },
});
assert.deepEqual(creatorTarget({ source: 'cloud', creators: [{ id: 5, name: 'A' }] }), {
  screen: 'creator',
  params: { id: 5 },
});
const two = creatorTarget({
  source: 'cloud',
  creators: [
    { id: 2, name: 'Kreator B' },
    { id: 1, name: 'Kreator A' },
  ],
});
assert.deepEqual(
  two.choose.map((c) => c.id),
  [1, 2]
);
assert.deepEqual(creatorTarget({ source: 'local', folderPath: '/x', channelName: 'X' }), {
  screen: 'localFolder',
  params: { path: '/x', name: 'X' },
});

assert.equal(seekTarget(0, 424, 12, 41), 0);
assert.equal(seekTarget(212, 424, 12, 40), 20);
assert.equal(seekTarget(999, 424, 12, 40), 40);
assert.equal(seekTarget(10, 0, 12, 40), 0);
