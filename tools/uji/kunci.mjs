// Kunci koleksi: kapan dikirim, ke mana, dan arti setiap jawaban server. Semua kunci di sini palsu.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { ASYNC_KEYS, SECURE_KEYS, collectBackup } from '../../src/data/backup.js';
import { API, LockedError, checkKey, fetchSyncPage } from '../../src/data/cloudApi.js';
import { cleanKey, lockReason, openRecords } from '../../src/data/kunci.js';

const KEY = 'CONTO-HPALS-UBUKA-NASLI-00000';
const calls = [];
let reply;
globalThis.fetch = async (url, options) => {
  calls.push({ url, headers: options.headers });
  return reply();
};
const answer = (status, body) => {
  reply = () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
};
const fails = (promise) =>
  promise.then(
    () => assert.fail('seharusnya gagal'),
    (e) => e
  );
const page = { head: 1, base: '', more: false, next: { rev: 1, id: 'z' }, items: [] };

// ---- header ----
answer(200, page);
assert.deepEqual(await fetchSyncPage(3, 'a b', null), page);
assert.equal(calls[0].url, `${API}/v1/sync?rev=3&id=a%20b`);
assert.deepEqual(calls[0].headers, { 'cache-control': 'no-cache' }); // persis seperti sebelumnya
await fetchSyncPage(0, '', KEY);
assert.equal(calls[1].headers.authorization, `Bearer ${KEY}`);
assert.ok(!calls[1].url.includes(KEY));

// Hasil tempelan dirapikan; tidak ada yang bisa merusak header.
assert.equal(cleanKey(`  conto-hpals ubuka\r\n`), 'conto-hpalsubuka');
assert.equal(cleanKey('A\u2013B\u00a0C\u200b😀'), 'ABC');
assert.equal(cleanKey(null), '');
assert.equal(cleanKey('x'.repeat(500)).length, 100);

// ---- jawaban /v1/sync ----
for (const reason of ['missing', 'invalid']) {
  answer(401, { error: 'ditolak', reason, required: true });
  const e = await fails(fetchSyncPage(0, '', KEY));
  assert.ok(e instanceof LockedError);
  assert.equal(e.locked, reason);
  assert.ok(!`${e.message}${e.stack}${JSON.stringify(e)}`.includes(KEY));
}
// Bukan jawaban kunci: koleksi yang tersimpan tidak boleh ikut tertutup.
for (const [status, body] of [
  [500, { reason: 'invalid' }],
  [503, 'sibuk'],
  [401, '<html>masuk wifi</html>'],
  [401, { error: 'lain' }],
  [404, {}],
  [200, '<html>'],
]) {
  answer(status, body);
  const e = await fails(fetchSyncPage(0, '', KEY));
  assert.equal(e.locked, undefined, `${status}`);
}
assert.equal(lockReason(403, { reason: 'invalid' }), null);
// Pesan galat dari mesin jaringan bisa memuat isi header, jadi tidak pernah diteruskan.
reply = () => {
  throw new TypeError(`Unexpected char in Authorization value: Bearer ${KEY}`);
};
const broken = await fails(fetchSyncPage(0, '', KEY));
assert.ok(!`${broken.message}${broken.stack}${broken.cause ?? ''}`.includes(KEY));

// ---- jawaban /v1/viewer ----
assert.deepEqual(await checkKey(KEY), { result: 'unreachable' });
calls.length = 0;
answer(200, { name: ' HP contoh ', required: false });
assert.deepEqual(await checkKey(KEY), { result: 'ok', name: 'HP contoh' });
assert.equal(calls[0].url, `${API}/v1/viewer`);
assert.equal(calls[0].headers.authorization, `Bearer ${KEY}`);
for (const [status, body, result] of [
  [401, { reason: 'invalid', required: true }, 'invalid'],
  [401, { reason: 'missing', required: true }, 'invalid'],
  [401, 'halaman masuk', 'unreachable'],
  [404, 'tidak ada', 'unsupported'],
  [500, {}, 'unreachable'],
  [200, '<html>', 'unreachable'],
]) {
  answer(status, body);
  assert.equal((await checkKey(KEY)).result, result, `${status} ${JSON.stringify(body)}`);
}

// ---- catatan yang disembunyikan ----
const records = ['m1', 'local-9', 'm2'].map((key) => ({ key }));
assert.deepEqual(openRecords(records, null), { shown: records, closed: 0 });
assert.deepEqual(openRecords(records, 'invalid'), { shown: [records[1]], closed: 2 });
assert.equal(records.length, 3);

// ---- cadangan ----
assert.deepEqual(SECURE_KEYS, []);
assert.deepEqual(
  ASYNC_KEYS.filter((k) => /viewer|key|lock/i.test(k)),
  []
);
const backup = await collectBackup({ getAsync: async () => 'isi', getSecure: async () => KEY });
assert.ok(!JSON.stringify(backup).includes(KEY));

// ---- sumber ----
// Hanya satu berkas yang boleh menulis header kunci, hanya satu yang membaca brankas, dan keduanya
// tidak mencatat apa pun.
const src = new URL('../../src/', import.meta.url);
const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js'));
const having = (re) => files.filter((f) => re.test(readFileSync(new URL(f, src), 'utf8'))).sort();
assert.deepEqual(having(/authorization|Bearer/i), ['data/cloudApi.js']);
assert.deepEqual(having(/reeloff_viewer_key/), ['data/kunciStore.js']);
assert.deepEqual(having(/\b(loadKey|fetchSyncPage)\(/), [
  'data/cloudApi.js',
  'data/kunciStore.js',
  'data/useCloudFeed.js',
]);
for (const f of ['data/cloudApi.js', 'data/kunci.js', 'data/kunciStore.js'])
  assert.ok(!/console\./.test(readFileSync(new URL(f, src), 'utf8')), f);
// Tidak ada yang menyerupai kunci asli di repo: contoh harus terbaca sebagai contoh.
for (const f of files)
  assert.ok(!/\b[0-9A-Z]{5}(-[0-9A-Z]{5}){4}\b/.test(readFileSync(new URL(f, src), 'utf8')), f);
