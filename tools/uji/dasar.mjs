// Setelan, navigasi, dan bentuk item.
import assert from 'node:assert/strict';

import { creatorsOf, toFeedItem } from '../../src/data/cloudData.js';
import { clock, displayName, hashtagsOf, playlistCount } from '../../src/data/items.js';
import { BACKUP_PREF_KEYS, defaultPrefs, readPref, writePref } from '../../src/data/prefs.js';
import { canGoBack, initialNav, navReducer } from '../../src/shell/navState.js';

assert.equal(defaultPrefs().fit, 'contain');
assert.equal(readPref('speed', '2'), 2);
assert.equal(readPref('speed', '2.0'), 1.5); // tidak dikenal: bawaan
assert.equal(readPref('theme', 'ungu'), 'auto');
assert.deepEqual(readPref('localFolders', writePref(['/a', '/b'])), ['/a', '/b']);
assert.equal(readPref('localFolders', '{rusak'), null);
assert.equal(readPref('dataSaver', writePref(true)), true);
assert.ok(BACKUP_PREF_KEYS.includes('@offreel_default_fit'));
assert.ok(!BACKUP_PREF_KEYS.includes('@reeloff_history_on'));

let s = initialNav();
assert.equal(canGoBack(s), false);
s = navReducer(s, { type: 'tab', tab: 'settings' });
s = navReducer(s, { type: 'open', name: 'cache' });
assert.equal(s.stack.length, 1);
s = navReducer(s, { type: 'back' });
assert.equal(s.tab, 'settings');
s = navReducer(s, { type: 'back' });
assert.equal(s.tab, 'home');
assert.equal(canGoBack(s), false);

const db = {
  base: 'https://x',
  media: {},
  folders: {},
  labels: {
    1: { id: 1, type: 'actor', name: 'Zed', avatar: 'aa11' },
    2: { id: 2, type: 'actor', name: 'Ana' }, // server lama: tanpa isian avatar
    3: { id: 3, type: 'tag', name: 'Tag 1' },
    4: { id: 4, type: 'country', name: 'Jepang' },
    5: { id: 5, type: 'character', name: 'Pemeran A' },
  },
};
const m = (labels) => ({
  id: 'a',
  name: 'a.mp4',
  file: 'a.mp4',
  item: 'i',
  kind: 'video',
  dim: '2D',
  labels,
});
assert.deepEqual(creatorsOf(db, m([])), []);
assert.equal(creatorsOf(db, m([1]))[0].avatarUrl, 'https://api.cafeisekai.stream/v1/avatar/1/aa11');
assert.deepEqual(
  creatorsOf(db, m([1, 2, 99])).map((c) => c.name),
  ['Ana', 'Zed']
);
assert.equal(creatorsOf(db, m([2]))[0].avatarUrl, null);
assert.deepEqual(
  hashtagsOf(toFeedItem(db, m([3, 1, 5, 4]))).map((h) => h.text),
  ['#2D', '🇯🇵 Jepang', '#Pemeran A', '#Tag 1']
);
assert.equal(displayName({ filename: 'Judul Bagus part 02.mp4', partNo: 2 }), 'Judul Bagus');
assert.equal(displayName({ filename: 'Judul 2.mp4' }), 'Judul 2');
assert.equal(playlistCount({ partStrong: true, partTotal: 12 }), 12);
assert.equal(clock(18.9), '00:18');
assert.equal(clock(3723), '1:02:03');
