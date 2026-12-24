// Riwayat, koleksi yang tidak ditemukan, dan halaman kreator.
import assert from 'node:assert/strict';

import { playList, seriesOf } from '../../src/data/cloudData.js';
import { snapshot } from '../../src/data/collections.js';
import {
  MAX_HISTORY,
  addHistory,
  dayTitle,
  groupByDay,
  parseHistory,
  removeHistory,
  timeOfDay,
} from '../../src/data/riwayat.js';
import {
  byKind,
  cloudReady,
  creatorMedia,
  localReady,
  missingKeys,
  playable,
  resolveRecords,
  shuffled,
  toggled,
} from '../../src/features/library/pustaka.js';

// Riwayat
const item = (id) => ({ id, filename: `${id}.mp4`, posterUri: `https://x/${id}` });
const now = new Date(2026, 9, 3, 14, 5).getTime();
let h = addHistory([], item('a'), now - 2000);
h = addHistory(h, item('b'), now - 1000);
h = addHistory(h, item('a'), now);
assert.deepEqual(
  h.map((r) => r.key),
  ['a', 'b']
);
assert.equal(h[0].savedAt, now);
assert.equal(h[0].thumb, 'https://x/a');
assert.equal(addHistory(h, null), h);
assert.deepEqual(
  removeHistory(h, 'a').map((r) => r.key),
  ['b']
);
let many = [];
for (let i = 0; i < MAX_HISTORY + 20; i++) many = addHistory(many, item(`m${i}`), now);
assert.equal(many.length, MAX_HISTORY);
assert.equal(many[0].key, `m${MAX_HISTORY + 19}`);
assert.deepEqual(parseHistory(null), []);
assert.deepEqual(parseHistory('{rusak'), []);
assert.deepEqual(parseHistory('{}'), []);
assert.equal(parseHistory(JSON.stringify([null, {}, h[0]])).length, 1);

const day = 86_400_000;
assert.equal(dayTitle(now, now), 'Hari ini');
assert.equal(dayTitle(new Date(2026, 9, 2, 23, 59).getTime(), now), 'Kemarin');
assert.equal(dayTitle(now - 2 * day, now), '1 Okt');
assert.equal(dayTitle(new Date(2025, 0, 5).getTime(), now), '5 Jan 2025');
const groups = groupByDay(
  [now, now - 60_000, now - day, now - 3 * day].map((t, i) => ({ key: `${i}`, savedAt: t })),
  now
);
assert.deepEqual(
  groups.map((g) => [g.title, g.data.length]),
  [
    ['Hari ini', 2],
    ['Kemarin', 1],
    ['30 Sep', 1],
  ]
);
assert.equal(timeOfDay(now), '14.05');

// Koleksi: hilang hanya bila sumbernya sudah siap
assert.equal(cloudReady({ db: null }), false);
assert.equal(cloudReady({ db: { rev: 0 } }), false);
assert.equal(cloudReady({ db: { rev: 3 }, loading: true }), false);
assert.equal(cloudReady({ db: { rev: 3 }, error: 'x' }), false);
assert.equal(cloudReady({ db: { rev: 3 } }), true);
assert.equal(localReady({ status: 'permission' }), false);
assert.equal(localReady({ status: 'ready', loading: true }), false);
assert.equal(localReady({ status: 'ready' }), true);

const records = ['a', 'hilang', 'local-9'].map((id) => snapshot(item(id), now));
const resolve = (id) => (id === 'a' ? item('a') : null);
const loading = resolveRecords(records, resolve, { cloud: false, local: false });
assert.deepEqual(
  loading.map((e) => e.status),
  ['ok', 'pending', 'pending']
);
assert.equal(missingKeys(loading).size, 0);
const ready = resolveRecords(records, resolve, { cloud: true, local: false });
assert.deepEqual([...missingKeys(ready)], ['hilang']);
assert.equal(ready[1].item.id, 'hilang');
assert.equal(ready[1].item.uri, undefined);
assert.equal(ready[1].item.thumbUri, 'https://x/hilang');
assert.deepEqual(
  playable(ready).map((i) => i.id),
  ['a']
);
assert.deepEqual([...toggled(new Set(['a']), 'a')], []);
assert.deepEqual([...toggled(new Set(['a']), 'b')], ['a', 'b']);

// Kreator
const m = (id, labels, extra) => ({
  id,
  name: id,
  file: `${id}.mp4`,
  item: 'i',
  kind: 'video',
  created_at: 1,
  labels,
  ...extra,
});
const db = {
  base: 'https://x',
  folders: {},
  labels: {
    1: { id: 1, type: 'actor', name: 'Ana' },
    2: { id: 2, type: 'tag', name: 'Tag' },
  },
  media: Object.fromEntries(
    [
      m('satu', [1], { created_at: 1 }),
      m('gambar', [1, 2], { created_at: 3, kind: 'image' }),
      m('tanpa', [2]),
      m('p2', [1], { series_id: 's', part_no: 2, created_at: 9 }),
      m('p1', [], { series_id: 's', part_no: 1, created_at: 2 }),
      m('sembunyi', [1]),
    ].map((x) => [x.id, x])
  ),
};
const hidden = new Set(['sembunyi']);
const series = seriesOf(db, hidden);
const ana = creatorMedia(db, series, hidden, 1);
assert.deepEqual(
  ana.map((x) => x.id),
  ['gambar', 'p1', 'satu'] // daftar putar sekali, diwakili part pertama
);
assert.deepEqual(
  creatorMedia(db, series, hidden, null).map((x) => x.id),
  ['tanpa']
);
assert.deepEqual(
  playList(db, series, ana).map((x) => x.id),
  ['gambar', 'p1', 'p2', 'satu']
);
assert.equal(byKind(ana, 'video').length, 2);
assert.equal(byKind(ana, 'image').length, 1);
assert.equal(byKind(ana, 'all').length, 3);
assert.deepEqual(shuffled([1, 2, 3], () => 0).sort(), [1, 2, 3]);
assert.deepEqual(
  shuffled([1, 2, 3], () => 0.999999),
  [1, 2, 3]
);
