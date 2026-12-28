// Pemeran (foto, bio, nama lain) dan bendera negara; termasuk data dari server lama.
import assert from 'node:assert/strict';

import { applyPage, emptyDb, seriesOf, toFeedItem, toPerson } from '../../src/data/cloudData.js';
import { hashtagsOf } from '../../src/data/items.js';
import { flagOf, labelText } from '../../src/data/negara.js';
import { buildIndex, matchLabels, search, selectedName } from '../../src/data/pencarian.js';
import { castOf, creatorMedia, personMedia } from '../../src/features/library/pustaka.js';

// Bendera.
for (const [names, flag] of [
  ['Inggris|inggris|UK|uk|Britania Raya|Inggris Raya', '🇬🇧'],
  ['Amerika|AS|USA|US|Amerika Serikat|amerika-serikat', '🇺🇸'],
  ['Cina|Tiongkok|China', '🇨🇳'],
  ['Korea|Korsel|Korea Selatan', '🇰🇷'],
  ['Korea Utara', '🇰🇵'],
  ['Jepang| JEPANG ', '🇯🇵'],
  ['Indonesia', '🇮🇩'],
  ['Turki|Türkiye', '🇹🇷'],
  ['Jerman', '🇩🇪'],
  ['Prancis|Perancis', '🇫🇷'],
  ['Belanda', '🇳🇱'],
  ['Thailand', '🇹🇭'],
  ['Arab Saudi', '🇸🇦'],
]) {
  for (const name of names.split('|')) assert.equal(flagOf(name), flag, name);
}
for (const name of ['', null, undefined, 'Narnia', '日本', 'A', '---', 'constructor'])
  assert.equal(flagOf(name), '', String(name));
assert.equal(labelText('country', 'Jepang'), '🇯🇵 Jepang');
assert.equal(labelText('country', 'Narnia'), '#Narnia');
assert.equal(labelText('tag', 'Jepang'), '#Jepang', 'hanya label negara yang berbendera');

// Isian pemeran.
const photo = (id, extra) => ({
  id,
  w: 2400,
  h: 3600,
  size: 3_812_345,
  type: 'image/png',
  ...extra,
});
const rara = {
  t: 'label',
  id: 12,
  type: 'character',
  name: 'Rara',
  avatar: '0011223344556677',
  person: { bio: ' Dua\nbaris ', alias: ['Lala', 'Lili'], photos: [photo('9f2c'), photo('aa11')] },
};
const p = toPerson(rara);
assert.equal(p.avatarUrl, 'https://api.cafeisekai.stream/v1/avatar/12/0011223344556677');
assert.equal(p.bio, 'Dua\nbaris');
assert.deepEqual(p.alias, ['Lala', 'Lili']);
assert.deepEqual(p.photos[0], {
  id: '9f2c',
  width: 2400,
  height: 3600,
  size: 3_812_345,
  small: 'https://api.cafeisekai.stream/v1/photo/9f2c/kecil',
  medium: 'https://api.cafeisekai.stream/v1/photo/9f2c/sedang',
  original: 'https://api.cafeisekai.stream/v1/photo/9f2c/asli',
});
assert.deepEqual(
  p.photos.map((x) => x.id),
  ['9f2c', 'aa11'],
  'urutan foto dari server'
);
// Tanpa foto bulat: foto utamanya dipakai.
assert.equal(toPerson({ ...rara, avatar: null }).avatarUrl, p.photos[0].small);
// Server lama atau isian kosong.
for (const person of [undefined, null, {}, { bio: null, alias: null, photos: null }]) {
  const old = toPerson({ id: 3, type: 'character', name: 'Lama', person });
  assert.deepEqual(old, {
    id: 3,
    name: 'Lama',
    avatarUrl: null,
    bio: '',
    alias: [],
    photos: [],
  });
}

// Pencarian nama lain, dari kotak cari dan dari "#".
const media = (id, name, labels, extra) => ({
  id,
  name,
  file: `${id}.mp4`,
  item: 'i',
  kind: 'video',
  dim: '2D',
  folder_id: '',
  labels,
  series_id: null,
  part_no: null,
  created_at: 1,
  ...extra,
});
const db = applyPage(emptyDb(), {
  base: 'https://contoh',
  next: { rev: 1, id: '' },
  items: [
    rara,
    { t: 'label', id: 1, type: 'country', name: 'Jepang' },
    { t: 'label', id: 2, type: 'character', name: 'Lalatina' },
    { t: 'media', ...media('a', 'satu.mp4', [12, 1]) },
    { t: 'media', ...media('b', 'dua.mp4', [2], { created_at: 5 }) },
    { t: 'media', ...media('s1', 'S.Part-01.mp4', [], { series_id: 's', part_no: 1 }) },
    { t: 'media', ...media('s2', 'S.Part-02.mp4', [12], { series_id: 's', part_no: 2 }) },
  ],
});
const series = seriesOf(db);
const index = buildIndex(db, series);
const ids = (query) => search(index, { query, sort: 'az' }).results.map((u) => u.id);
assert.deepEqual(ids('lili'), ['s1', 'a']);
assert.deepEqual(ids('rara'), ['s1', 'a']);
assert.deepEqual(
  matchLabels(index, '#lala').map((l) => [l.name, l.alias, l.type]),
  [
    ['Lalatina', undefined, 'character'],
    ['Rara', 'Lala', 'character'],
  ]
);
assert.equal(matchLabels(index, '#rar')[0].alias, undefined);
assert.equal(selectedName(index, 'l1'), '🇯🇵 Jepang');
assert.equal(selectedName(index, 'l12'), '#Rara');

// Halaman pemeran: playlist diwakili part pertama, cocok bila salah satu part cocok.
assert.deepEqual(
  personMedia(db, series, new Set(), 12).map((m) => m.id),
  ['a', 's1']
);
assert.deepEqual(personMedia(db, series, new Set(['a']), 12).length, 1);
assert.deepEqual(personMedia(db, series, new Set(), 99), []);

// Pemeran di halaman kreator: daftar putar dihitung satu, hanya label pemeran.
{
  const all = Object.values(db.media).filter((m) => ['a', 's1'].includes(m.id));
  assert.deepEqual(
    castOf(db, series, all)
      .filter((x) => x.label.id === 12)
      .map((x) => x.count),
    [2]
  );
  assert.ok(
    castOf(db, series, creatorMedia(db, series, new Set(), null)).every(
      (x) => x.label.type === 'character'
    )
  );
}

// Keterangan video: negara berbendera, pemeran membuka halamannya.
assert.deepEqual(hashtagsOf(toFeedItem(db, db.media.a, series)), [
  { key: 'dim', text: '#2D', filter: { dim: '2D' } },
  { key: 'l1', text: '🇯🇵 Jepang', filter: { labelId: 1 } },
  { key: 'l12', text: '#Rara', person: 12 },
]);

// Kreator punya isian yang sama. Foto bulat di feed memakai avatar, atau foto utamanya.
{
  const studio = { ...rara, id: 20, type: 'actor', name: 'Studio' };
  assert.equal(toPerson(studio).photos.length, 2);
  const one = applyPage(emptyDb(), {
    base: 'https://contoh',
    next: { rev: 1, id: '' },
    items: [
      studio,
      { ...studio, id: 21, name: 'Tanpa Avatar', avatar: null },
      { t: 'label', id: 22, type: 'actor', name: 'Lama', avatar: 'ab', person: null },
      { t: 'label', id: 23, type: 'actor', name: 'Kosong' },
      { t: 'media', ...media('a', 'satu.mp4', [20, 21, 22, 23]) },
    ],
  });
  assert.deepEqual(
    toFeedItem(one, one.media.a).creators.map((x) => [x.name, x.avatarUrl?.split('/v1/')[1]]),
    [
      ['Kosong', undefined],
      ['Lama', 'avatar/22/ab'],
      ['Studio', 'avatar/20/0011223344556677'],
      ['Tanpa Avatar', 'photo/9f2c/kecil'],
    ]
  );
  const all = buildIndex(one, seriesOf(one));
  assert.equal(search(all, { query: 'lili' }).results.length, 1);
  assert.equal(matchLabels(all, '#lili')[0].type, 'actor');
}
