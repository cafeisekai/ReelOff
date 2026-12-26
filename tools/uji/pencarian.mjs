// Pencarian: aturan tampil, label berkelompok, relevansi, saringan, urutan, dan kecepatan.
import assert from 'node:assert/strict';

import { emptyDb, seriesOf } from '../../src/data/cloudData.js';
import {
  buildIndex,
  formatCount,
  getIndex,
  initialSelected,
  matchLabels,
  playItems,
  search,
  selectedName,
  viewMode,
} from '../../src/data/pencarian.js';

// Aturan tampil.
assert.equal(viewMode(''), 'chips');
assert.equal(viewMode('ab'), 'chips');
assert.equal(viewMode(' a b '), 'chips');
assert.equal(viewMode('abc'), 'results');
for (const q of ['花', 'の', 'カ', '한', 'ｱ', '𠮷']) assert.equal(viewMode(q), 'results', q);
assert.equal(viewMode('。'), 'chips');
assert.equal(viewMode('éé'), 'chips');
assert.equal(viewMode('#'), 'chips');
assert.equal(viewMode('#t'), 'labels');
assert.equal(viewMode('#花', ['l1']), 'labels');
assert.equal(viewMode('', ['l1']), 'results');
assert.equal(viewMode('ab', ['l1']), 'results');

assert.equal(formatCount(999), '999');
assert.equal(formatCount(1000), '999+');
assert.deepEqual(initialSelected({ labelId: 7 }), ['l7']);
assert.deepEqual(initialSelected({ dim: '2D' }), ['d2D']);
assert.deepEqual(initialSelected({ none: 'actor' }), ['nactor']);
assert.deepEqual(initialSelected({}), []);

const media = (id, name, extra = {}) => ({
  id,
  name,
  file: `${id}.mp4`,
  item: 'i',
  kind: 'video',
  dim: '2D',
  folder_id: '',
  labels: [],
  series_id: null,
  part_no: null,
  created_at: 100,
  ...extra,
});
const library = (list, labels = {}, folders = {}) => ({
  ...emptyDb(),
  labels,
  folders,
  media: Object.fromEntries(list.map((m) => [m.id, m])),
});
const label = (id, type, name) => ({ id, type, name });

// Relevansi: nilai tiap tingkat, seri = terbaru.
const rel = library(
  [
    media('f', 'lain.mp4', { folder_id: 'x', created_at: 900 }),
    media('l', 'lain2.mp4', { labels: [1], created_at: 800 }),
    media('m', 'xxmarikaxx.mp4', { created_at: 700 }),
    media('w', 'foto marika.mp4', { created_at: 600 }),
    media('p', 'marikaku.mp4', { created_at: 500 }),
    media('e', 'Márika.mp4', { created_at: 400 }),
    media('p2', 'marikamu.mp4', { created_at: 501 }),
  ],
  { 1: label(1, 'tag', 'Marika Fans') },
  { x: { name: 'folder marika' } }
);
const relIndex = buildIndex(rel, seriesOf(rel));
const ids = (index, options) => search(index, options).results.map((u) => u.id);
assert.deepEqual(ids(relIndex, { query: 'MARIKA' }), ['e', 'p2', 'p', 'w', 'm', 'l', 'f']);
// Tiap kata harus cocok; nilainya dijumlah: foto(80)+marika(60) > xx(80)+foto(tidak ada).
assert.deepEqual(ids(relIndex, { query: 'foto marika' }), ['w']);
assert.deepEqual(ids(relIndex, { query: 'marika tidakada' }), []);
assert.deepEqual(ids(relIndex, { query: 'marika fans' }), ['l']);
assert.deepEqual(ids(relIndex, { query: 'marika', sort: 'new' }), [
  'f',
  'l',
  'm',
  'w',
  'p2',
  'p',
  'e',
]);
assert.equal(ids(relIndex, { sort: 'old' })[0], 'e');
assert.deepEqual(ids(relIndex, { sort: 'az' }).slice(0, 3), ['w', 'f', 'l']);
const two = library([
  media('a', 'alpha zzbeta.mp4', { created_at: 900 }), // 80 + 40
  media('b', 'xx alpha beta.mp4', { created_at: 100 }), // 60 + 60
  media('c', 'alpha beta.mp4', { created_at: 50 }), // 80 + 60
]);
assert.deepEqual(ids(buildIndex(two, seriesOf(two)), { query: 'alpha beta' }), ['c', 'a', 'b']);

// Label, playlist, #uncategorized, tersembunyi.
const lib = library(
  [
    media('a', 'foto2.jpg', { kind: 'image', file: 'a.jpg', labels: [1, 4] }),
    media('b', 'foto10.jpg', { kind: 'image', file: 'b.jpg', dim: 'Real' }),
    media('p2', 'Uji.Part-02.mp4', { series_id: 's', part_no: 2, labels: [1, 2], dim: '3D' }),
    media('p1', 'Uji.Part-01.mp4', { series_id: 's', part_no: 1, labels: [3], created_at: 200 }),
    media('g', 'gerak.gif', { kind: 'image', file: 'g.gif', animated: 1, labels: [2] }),
    media('h', 'rahasia.mp4', { labels: [5] }),
  ],
  {
    1: label(1, 'country', 'Jepang'),
    2: label(2, 'tag', 'warna'),
    3: label(3, 'tag', 'Awan'),
    4: label(4, 'actor', 'Ana'),
    5: label(5, 'tag', 'tersembunyi'),
  }
);
const hidden = new Set(['h']);
const series = seriesOf(lib, hidden);
const index = getIndex(lib, series, hidden);
assert.equal(getIndex(lib, series, hidden), index, 'indeks dibangun sekali per daftar');
const group = (type) => index.groups.find((g) => g.type === type).items;
assert.deepEqual(
  index.groups.map((g) => g.title),
  ['Jenis', 'Negara', 'Pemeran', 'Kreator', 'Tag']
);
assert.deepEqual(
  group('tag').map((l) => [l.name, l.count]),
  [
    ['Awan', 1],
    ['warna', 2],
    ['uncategorized', 2],
  ]
);
assert.ok(!group('dim').some((l) => l.name === 'uncategorized'));
assert.deepEqual(
  group('dim').map((l) => [l.name, l.count]),
  [
    ['2D', 3],
    ['3D', 1],
    ['Real', 1],
  ]
);
assert.deepEqual(group('character'), [{ key: 'ncharacter', name: 'uncategorized', count: 4 }]);
// Playlist satu hasil, diwakili part pertama; cocok bila salah satu part cocok.
assert.deepEqual(ids(index, { selected: ['l1', 'l2'] }), ['p1']);
assert.deepEqual(ids(index, { selected: ['l1', 'l4'] }), ['a']);
assert.deepEqual(ids(index, { selected: ['l3', 'l2'] }), []);
assert.deepEqual(ids(index, { query: 'jepang', selected: ['d2D'] }), ['a']);
assert.deepEqual(ids(index, { selected: ['nactor'], sort: 'az' }), ['b', 'g', 'p1']);
assert.deepEqual(ids(index, { type: 'gif' }), ['g']);
assert.deepEqual(ids(index, { type: 'video' }), ['p1']);
assert.deepEqual(ids(index, { type: 'image', sort: 'az' }), ['a', 'b']);
assert.deepEqual(ids(index, { sort: 'az' }), ['a', 'b', 'g', 'p1']);
assert.equal(search(index, { selected: ['l2'] }).counts.get('l1'), 1);
assert.deepEqual(
  playItems(lib, series, search(index, { selected: ['l2'], sort: 'az' }).results).map((i) => i.id),
  ['g', 'p1', 'p2']
);
// Daftar label untuk "#".
assert.deepEqual(
  matchLabels(index, '#A').map((l) => l.name),
  ['Ana', 'Awan', 'Jepang', 'Real', 'warna']
);
assert.deepEqual(matchLabels(index, '#tersem'), []);
assert.equal(matchLabels(index, '#uncat').length, 4);
assert.deepEqual(
  matchLabels(index, '#a', ['l3']).map((l) => l.name),
  ['Ana', 'Jepang', 'Real', 'warna']
);
assert.equal(selectedName(index, 'l1'), '🇯🇵 Jepang');
assert.equal(selectedName(index, 'd2D'), '#2D');
assert.equal(selectedName(index, 'nactor'), 'Tanpa kreator');

// 999+ dan kecepatan pada 10.000 media.
const labels = {};
const types = ['country', 'character', 'actor', 'tag'];
for (let i = 1; i <= 400; i++) labels[i] = label(i, types[i % 4], `Label ${i}`);
const many = library(
  Array.from({ length: 10_000 }, (_, i) =>
    media(`m${i}`, `Contoh Video ${i} ${['pagi', 'sore', 'malam'][i % 3]}.mp4`, {
      labels: [1 + (i % 400), 1 + ((i * 7) % 400), 1 + ((i * 13) % 400)],
      dim: ['2D', '3D', 'Real'][i % 3],
      folder_id: 'f',
      created_at: (i * 7919) % 100_000,
      series_id: i % 10 < 2 ? `s${Math.floor(i / 10)}` : null,
      part_no: i % 10 < 2 ? (i % 10) + 1 : null,
    })
  ),
  labels,
  { f: { name: 'Koleksi Contoh' } }
);
const manySeries = seriesOf(many);
let start = performance.now();
const big = buildIndex(many, manySeries);
const built = performance.now() - start;
assert.equal(formatCount(big.groups[0].items.reduce((n, l) => n + l.count, 0)), '999+');
let worst = 0;
for (const options of [
  {},
  { query: 'contoh' },
  { query: 'contoh video malam', sort: 'az' },
  { query: 'label 39' },
  { query: 'tidak ada sama sekali' },
  { selected: ['d2D'], type: 'video', sort: 'old' },
  { query: 'koleksi', selected: ['ncountry'] },
]) {
  start = performance.now();
  search(big, options);
  worst = Math.max(worst, performance.now() - start);
}
assert.ok(worst < 100, `pencarian terlama ${worst.toFixed(1)} ms`);
start = performance.now();
const all = playItems(many, manySeries, search(big).results);
const played = performance.now() - start;
assert.equal(all.length, 10_000);
console.log(
  `LULUS pencarian · indeks ${built.toFixed(0)} ms, cari terlama ${worst.toFixed(1)} ms, ` +
    `susun daftar putar 10.000 ${played.toFixed(0)} ms`
);
