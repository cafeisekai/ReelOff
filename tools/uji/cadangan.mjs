// Cadangan: berkas dari 2.0.2 terbuka di 3.0 dan koleksinya utuh; bolak-balik dengan kunci baru.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  ASYNC_KEYS,
  applyBackup,
  collectBackup,
  decryptBackup,
  encryptBackup,
} from '../../src/data/backup.js';
import * as C from '../../src/data/collections.js';
import { PREFS, readPref, writePref } from '../../src/data/prefs.js';

// Dibuat sekali dengan src/utils/backup.js dari ReelOFF 2.0.2 (commit dd9b1c5), berisi data
// tiruan untuk keempat kuncinya: media tersembunyi, koleksi, rasio "cover", kecepatan "2".
const DARI_202 =
  'UkxPRkYxVRh3Mg2gqHPl86dQKTidIwNeaLfd2OthT0T9v7++k9lx9HWVkmA1odHREnlSPjocwChsBbjwsH98dJjWDuNlDi/cxPATZzvbq53ssyB3o+yk+4faPv/62tSt3ld78ARSPtZ82JuPmk/Cb96ro8Jcxg9pbiQNIZp4GfgC8W/bQafrpiG3KX4Cy6TYo7eYe6Xm0oMbueKXJqUxkQ5FM36nx1wotUvjUdPB9ODRbnTpGmRITrzj41kQsIi8I6g0STnf5DWifOz6i1qj17yR9UyhTPF2tPlgVlUNE1+9mXcXgyyjPHQMkny2ufz6+ZFwLOWQfUuRidkC0ldMz3Md62FzmDH6FvzRQKiWiaZlEAVGLdREAFvtBHkYKM6OObHPrsivZMVGesNkGxggvfTky3W1I9sTJkZYJr7V7n6nJhcHfoEf4pxVjGghhDwpFUPiaQoHEKN2Vi3VLdOCwK7iTfQMhYldX1BIVEqMStd/UxCcjMhchwGVDjAwZXzQMH4ohHRW1NYvK1TgiZ7s2JMwXj7Z++S97wMnmznK86XUOjvKW99a1p6Sw9fJTa8E+6NndgNQT7shvP48vrA/D8bOUvXWcxKCWSXvW3lmj89dysatOQ8s7GNCmEukJGiSlZN3rOBTUuhpbHIs';

const deps = {
  sha256: async (b) => new Uint8Array(crypto.createHash('sha256').update(b).digest()),
  randomBytes: async (n) => new Uint8Array(crypto.randomBytes(n)),
};
const memory = (data = {}) => ({
  data,
  getAsync: async (k) => data[k] ?? null,
  getSecure: async () => null,
  setAsync: async (k, v) => {
    data[k] = v;
  },
  setSecure: async () => assert.fail('tidak ada data rahasia'),
});
const prefsOf = (data) =>
  Object.fromEntries(Object.entries(PREFS).map(([n, p]) => [n, readPref(n, data[p.key])]));

// ---- berkas 2.0.2 ----
const lama = memory();
const payload = await decryptBackup(new Uint8Array(Buffer.from(DARI_202, 'base64')), deps);
assert.equal(await applyBackup(payload, lama), 4);
const koleksi = C.normalizeState(JSON.parse(lama.data[C.STORAGE_KEY]));
assert.deepEqual(
  koleksi.collections.map((c) => [c.id, c.name, c.keys]),
  [
    ['liked', 'Disukai', ['m1', 'm2']],
    ['c1', 'Koleksi Contoh', ['m2']],
  ]
);
assert.deepEqual(Object.keys(koleksi.records), ['m1', 'm2']);
assert.deepEqual(JSON.parse(lama.data['@reeloff_cloud_hidden']), ['m9']);
const p = prefsOf(lama.data);
assert.equal(p.fit, 'cover');
assert.equal(p.speed, 2);
// Kunci yang belum ada di 2.0.2 memakai nilai bawaan.
for (const [name, def] of Object.entries(PREFS)) {
  if (name !== 'fit' && name !== 'speed') assert.deepEqual(p[name], def.init, name);
}

// ---- bolak-balik dengan kunci baru ----
const baru = {
  theme: 'dark',
  localFolders: ['/storage/emulated/0/Download/Contoh'],
  dataSaver: true,
  cacheLimitMb: 2048,
  recents: 'blank',
  viewLiked: 'list',
  viewLocal: 'list',
  history: false,
};
const asal = memory({ [C.STORAGE_KEY]: lama.data[C.STORAGE_KEY], '@reeloff_history': '[1]' });
for (const [name, value] of Object.entries(baru)) asal.data[PREFS[name].key] = writePref(value);
const bytes = await encryptBackup(await collectBackup(asal), deps);
const tujuan = memory();
await applyBackup(await decryptBackup(bytes, deps), tujuan);
const q = prefsOf(tujuan.data);
for (const [name, value] of Object.entries(baru)) {
  if (name !== 'history') assert.deepEqual(q[name], value, name);
}
assert.equal(tujuan.data[C.STORAGE_KEY], lama.data[C.STORAGE_KEY]);

// Riwayat tidak ikut: baik isinya maupun sakelarnya.
assert.ok(!ASYNC_KEYS.some((k) => k.includes('history') && !k.includes('view')));
assert.equal(tujuan.data[PREFS.history.key], undefined);
assert.equal(tujuan.data['@reeloff_history'], undefined);
