// Tampilan Kotlin yang dipakai JavaScript harus selamat dari R8 di APK rilis: turunan ExpoView, dan
// yang bukan tampilan pertama harus punya Name(...) tertulis. Tanpa itu tampilannya diam-diam kosong.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const akar = new URL('../../', import.meta.url);
const kotlin = new URL(
  'modules/reeloff-files/android/src/main/java/expo/modules/reelofffiles/',
  akar
);
const modul = readFileSync(new URL('ReeloffFilesModule.kt', kotlin), 'utf8');

const tampilan = [...modul.matchAll(/^ {4}View\((\w+)::class\) \{([\s\S]*?)^ {4}\}/gm)];
assert.equal(tampilan.length, (modul.match(/\bView\(\w+::class\)/g) || []).length);
for (const [, kelas] of tampilan) {
  const isi = readFileSync(new URL(`${kelas}.kt`, kotlin), 'utf8');
  assert.match(
    isi,
    new RegExp(`class ${kelas}\\([^)]*\\) : ExpoView\\(`),
    `${kelas} bukan ExpoView`
  );
}

const nama = new Set(
  tampilan.map(([, , isi]) => isi.match(/Name\("(\w+)"\)/)?.[1]).filter(Boolean)
);
let diminta = 0;
for (const f of readdirSync(new URL('src/', akar), { recursive: true })) {
  if (!f.endsWith('.js')) continue;
  const js = readFileSync(new URL(`src/${f}`, akar), 'utf8');
  for (const [, n] of js.matchAll(/requireNativeView\('ReeloffFiles', '(\w+)'\)/g)) {
    diminta += 1;
    assert.ok(nama.has(n), `${f} meminta ${n}, tetapi tidak ada Name("${n}")`);
  }
}
assert.ok(diminta > 0);
