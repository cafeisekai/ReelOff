// node scripts/test-cloud.mjs
import assert from 'node:assert/strict';

import {
  emptyDb,
  feedIds,
  labelCounts,
  labelFacets,
  playList,
  searchMedia,
  mergeOrder,
  seriesOf,
  syncDb,
  toFeedItem,
} from '../src/utils/cloudData.js';
import { snapshot } from '../src/utils/collections.js';

const media = (id, extra = {}) => ({
  t: 'media',
  id,
  folder_id: '',
  name: `${id}.mp4`,
  kind: 'video',
  dim: '2D',
  store: 'ia',
  item: 'batch-1',
  file: `${id}.mp4`,
  series_id: null,
  part_no: null,
  animated: 0,
  rev: 1,
  ...extra,
});
const page = (items, next, more = false, head = next.rev) => ({
  head,
  base: 'https://archive.org/download',
  more,
  next,
  items,
});
const server = (pages) => {
  const asked = [];
  return { asked, fetch: async (rev, id) => (asked.push([rev, id]), pages.shift()) };
};

// Dua halaman, lalu buka kedua kali = 1 request tanpa perubahan.
let s = server([
  page([media('005', { series_id: 's', part_no: 2 })], { rev: 1, id: 'm:005' }, true),
  page(
    [
      media('006', { series_id: 's', part_no: 1 }),
      media('001', { kind: 'image', file: '001.jpg' }),
    ],
    { rev: 2, id: 'm:006' }
  ),
]);
let r = await syncDb(emptyDb(), s.fetch);
assert.equal(r.requests, 2);
assert.equal(r.changed, 3);
assert.deepEqual(s.asked, [
  [0, ''],
  [1, 'm:005'],
]);

const db = r.db;
s = server([page([], { rev: 2, id: 'm:006' })]);
r = await syncDb(db, s.fetch);
assert.equal(r.requests, 1);
assert.equal(r.changed, 0);

// Playlist diwakili part pertama; bila disembunyikan, part berikutnya menggantikan.
const series = seriesOf(db);
assert.deepEqual(feedIds(db, series).sort(), ['001', '006']);
const hidden = new Set(['006']);
assert.deepEqual(feedIds(db, seriesOf(db, hidden), hidden).sort(), ['001', '005']);

const video = toFeedItem(db, db.media['006'], series);
assert.equal(video.uri, 'https://archive.org/download/batch-1/006.mp4');
assert.equal(video.partTotal, 2);
const image = toFeedItem(db, db.media['001'], series);
assert.equal(image.uri, 'https://archive.org/download/batch-1/001_p.webp');
assert.equal(image.originalUri, 'https://archive.org/download/batch-1/001.jpg');
const gif = toFeedItem(db, media('g', { kind: 'image', file: 'g.gif', animated: 1 }), series);
assert.ok(gif.uri.endsWith('/g.gif'));
assert.equal(gif.originalUri, undefined);

// Penghapusan, dan database server yang dibuat ulang.
s = server([
  page([{ t: 'deleted', kind: 'media', id: '001', rev: 3 }], { rev: 3, id: 'd:media:001' }),
]);
r = await syncDb(db, s.fetch);
assert.equal(r.db.media['001'], undefined);
assert.ok(db.media['001'], 'daftar lama tidak diubah');
s = server([page([], { rev: 3, id: 'x' }, false, 1), page([media('n')], { rev: 1, id: 'm:n' })]);
r = await syncDb(r.db, s.fetch);
assert.deepEqual(Object.keys(r.db.media), ['n']);

assert.deepEqual(mergeOrder(['b', 'a', 'x'], ['a', 'b', 'c']), ['b', 'a', 'c']);
console.log('LULUS');

// Cari + saringan.
const lib = emptyDb();
lib.labels = {
  1: { id: 1, type: 'country', name: 'Jepang' },
  2: { id: 2, type: 'tag', name: 'warna' },
};
lib.media = Object.fromEntries(
  [
    media('a', { name: 'foto2.jpg', kind: 'image', labels: [1] }),
    media('b', { name: 'foto10.jpg', kind: 'image', dim: 'Real', labels: [] }),
    media('p2', { name: 'Uji.Part-02.mp4', series_id: 's', part_no: 2, labels: [1, 2] }),
    media('p1', { name: 'Uji.Part-01.mp4', series_id: 's', part_no: 1, labels: [] }),
  ].map((m) => [m.id, m])
);
const libSeries = seriesOf(lib);
const find = (f) => searchMedia(lib, libSeries, new Set(), f).map((m) => m.id);
assert.deepEqual(find(), ['a', 'b', 'p1']);
assert.deepEqual(find({ query: 'FOTO jepang' }), ['a']);
assert.deepEqual(find({ dim: 'Real' }), ['b']);
assert.deepEqual(find({ country: 1, tag: 2 }), ['p1']);
assert.deepEqual(find({ query: 'tidak ada' }), []);
assert.deepEqual(
  labelFacets(lib).country.map((l) => l.name),
  ['Jepang']
);
assert.deepEqual(
  playList(lib, libSeries, searchMedia(lib, libSeries, new Set(), { tag: 2 })).map((i) => i.id),
  ['p1', 'p2']
);
assert.deepEqual(find({ type: 'image' }), ['a', 'b']);
assert.deepEqual(find({ type: 'video' }), ['p1']);
assert.deepEqual(find({ type: 'gif' }), []);
lib.media.b.animated = 1;
assert.deepEqual(find({ type: 'gif' }), ['b']);
assert.equal(labelCounts(lib).get(1), 2);
console.log('LULUS cari');

// Koleksi: hanya id yang dipakai untuk mencari lagi, tautan tidak disimpan.
const rec = snapshot(toFeedItem(db, db.media['006'], series), 1);
assert.equal(rec.source, 'cloud');
assert.equal(rec.key, '006');
assert.equal(rec.uri, undefined);
assert.ok(rec.thumb.endsWith('/006_p.webp'));
console.log('LULUS koleksi');
