// Daftar media dan koleksi.
import assert from 'node:assert/strict';

import {
  emptyDb,
  feedIds,
  isAlbum,
  mergeOrder,
  playList,
  seriesOf,
  syncDb,
  toFeedItem,
} from '../../src/data/cloudData.js';
import { snapshot } from '../../src/data/collections.js';
import { albumCount, displayName, kindOf, playlistCount } from '../../src/data/items.js';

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

// Koleksi: hanya id yang dipakai untuk mencari lagi, tautan tidak disimpan.
const rec = snapshot(toFeedItem(db, db.media['006'], series), 1);
assert.equal(rec.source, 'cloud');
assert.equal(rec.key, '006');
assert.equal(rec.uri, undefined);
assert.ok(rec.thumb.endsWith('/006_p.webp'));
console.log('LULUS koleksi');

// Playlist yang semua isinya gambar diam menjadi satu album.
{
  const pic = (id, no, extra) =>
    media(id, {
      name: `Set.Part-0${no}.jpg`,
      kind: 'image',
      file: `${id}.jpg`,
      series_id: 'a',
      part_no: no,
      ...extra,
    });
  const make = (...rows) => ({
    ...emptyDb(),
    media: Object.fromEntries(rows.map((m) => [m.id, m])),
  });
  const album = make(pic('a2', 2), pic('a1', 1), pic('a3', 3));
  const sets = seriesOf(album);
  assert.ok(isAlbum(sets.get('a')));
  assert.deepEqual(feedIds(album, sets), ['a1']);
  const item = toFeedItem(album, album.media.a1, sets);
  assert.equal(item.id, 'a1');
  assert.deepEqual(
    item.images.map((im) => im.id),
    ['a1', 'a2', 'a3']
  );
  assert.ok(item.images.every((im) => im.uri.endsWith('_p.webp') && im.originalUri));
  assert.equal(displayName(item), 'Set');
  assert.equal(playlistCount(item), 0, 'album tidak punya kotak Daftar Putar');
  assert.equal(albumCount(item), 3);
  assert.equal(kindOf(item), 'album');
  const other = toFeedItem(album, album.media.a2, sets);
  assert.equal(other.images, undefined, 'gambar lain di album tetap tunggal');
  assert.equal(playlistCount(other), 0);
  assert.deepEqual(
    playList(album, sets, [album.media.a1]).map((i) => i.id),
    ['a1'],
    'album tidak dibentangkan'
  );

  // Ada video atau GIF di dalamnya: tetap Daftar Putar.
  for (const extra of [{ kind: 'video', file: 'b.mp4' }, { file: 'b.gif' }, { animated: 1 }]) {
    const mixed = make(pic('a1', 1), pic('b', 2, extra));
    const s = seriesOf(mixed);
    const first = toFeedItem(mixed, mixed.media.a1, s);
    assert.equal(first.images, undefined);
    assert.equal(playlistCount(first), 2);
    assert.equal(playList(mixed, s, [mixed.media.a1]).length, 2);
  }
  // Tinggal satu gambar: gambar biasa.
  const left = seriesOf(album, new Set(['a1', 'a2']));
  assert.equal(toFeedItem(album, album.media.a3, left).images, undefined);
}
