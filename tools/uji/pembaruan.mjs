// Pembaruan: bandingkan versi, periksa latest.json, alamat asing ditolak, jeda dan tunda.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import * as U from '../../src/features/update/logika.js';

const apk = 'https://github.com/cafeisekai/ReelOff/releases/download/v3.0.0/ReelOFF-v3.0.0.apk';
const sha = 'a'.repeat(64);
const latest = { version: '3.0.0', versionCode: 30000, apk, size: 21_000_000, sha256: sha };

const ok = U.parseLatest({ ...latest, sha256: sha.toUpperCase(), notes: ['Tampilan baru', 5, ''] });
assert.equal(ok.sha256, sha);
assert.deepEqual(ok.notes, ['Tampilan baru']);
assert.deepEqual(U.parseLatest(latest).notes, []);

// Versi sama, lebih baru, lebih lama.
assert.equal(U.isNewer(ok, 30000), false);
assert.equal(U.isNewer(ok, 29999), true);
assert.equal(U.isNewer(ok, 30001), false);

// SHA-256 salah bentuk dan isian lain yang rusak.
for (const bad of [
  { sha256: 'a'.repeat(63) },
  { sha256: 'g'.repeat(64) },
  { sha256: undefined },
  { versionCode: '30000' },
  { versionCode: 0 },
  { versionCode: 1.5 },
  { size: -1 },
  { version: '3.0.0/../x' },
  { apk: undefined },
]) {
  assert.equal(U.parseLatest({ ...latest, ...bad }), null, JSON.stringify(bad));
}
assert.equal(U.parseLatest(null), null);
assert.equal(U.parseLatest('<html>'), null);

// Alamat asing ditolak.
assert.equal(U.isAllowedApkUrl(apk), true);
const base = 'https://github.com/cafeisekai/ReelOff/releases/';
for (const url of [
  'http://github.com/cafeisekai/ReelOff/releases/download/v3/a.apk',
  'https://GitHub.com/cafeisekai/ReelOff/releases/download/v3/a.apk',
  'HTTPS://github.com/cafeisekai/ReelOff/releases/download/v3/a.apk',
  'https://github.com.contoh.test/cafeisekai/ReelOff/releases/download/v3/a.apk',
  'https://github.com@contoh.test/cafeisekai/ReelOff/releases/download/v3/a.apk',
  'https://contoh.test/a.apk',
  'https://github.com/lain/ReelOff/releases/download/v3/a.apk',
  `${base}download/../../../../lain/repo/releases/download/v1/a.apk`,
  `${base}download/%2e%2e/a.apk`,
  `${base}download/../a.apk`,
  `${base}download/./a.apk`,
  `${base}download/v3\\..\\a.apk`,
  `${base}download/v3/a@contoh.test.apk`,
  `${base}download/v3/a.apk?ke=lain`,
  `${base}download/v3/a.apk#x`,
  `${base}download/v3/a.apk\n`,
  `${base}download/v3/a.zip`,
  `${base}download//a.apk`,
  null,
]) {
  assert.equal(U.isAllowedApkUrl(url), false, String(url));
}

// Jeda 12 jam, tunda 24 jam per versi.
const now = 1_800_000_000_000;
const H = 3_600_000;
assert.equal(U.shouldCheck(0, now), true);
assert.equal(U.shouldCheck(now - 11 * H, now), false);
assert.equal(U.shouldCheck(now - 12 * H, now), true);
assert.equal(U.shouldCheck(now + H, now), true); // jam HP dimundurkan
const later = U.snooze(30000, now);
assert.equal(U.isSnoozed(later, 30000, now + 23 * H), true);
assert.equal(U.isSnoozed(later, 30000, now + 24 * H), false);
assert.equal(U.isSnoozed(later, 30100, now + H), false);
assert.equal(U.isSnoozed(null, 30000, now), false);
assert.equal(U.isSnoozed(later, 30000, now - 48 * H), false);

// "Yang baru": sekali setelah naik versi, tidak pada pemasangan pertama.
assert.equal(U.justUpdated(null, 30000), false);
assert.equal(U.justUpdated('29999', 30000), true);
assert.equal(U.justUpdated('30000', 30000), false);
assert.equal(U.justUpdated('30100', 30000), false);

assert.equal(U.formatSize(0), '0 MB');
assert.equal(U.formatSize(900), '1 KB');
assert.equal(U.formatSize(1024 * 1024 * 1.5), '1,5 MB');
assert.equal(U.formatSize(21_000_000), '20,0 MB');
assert.equal(U.formatSize(1024 ** 3), '1,00 GB');
assert.equal(U.formatSize(undefined), '–');
assert.ok(U.errorMessage('SHA256').includes('rusak'));
assert.equal(U.errorMessage('ANEH'), U.errorMessage('FAILED'));

// Isi "Yang baru" harus untuk versi di app.json.
const { default: catatan } = await import('../../src/features/update/catatan.js');
const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
assert.equal(catatan.version, expo.version.replace(/-.*/, ''));
