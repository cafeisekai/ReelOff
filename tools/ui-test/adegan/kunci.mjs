// Kunci koleksi: semua jawaban server, di setiap layar yang menampilkan isi koleksi.
// Kunci di sini palsu. Kontraknya: claude/kontrak-kunci-penonton.md di Project.
import assert from 'node:assert/strict';

import { syncPage } from '../data.mjs';

const BENAR = 'CONTO-HPALS-UBUKA-NASLI-00000';
const LAMA = 'CONTO-HPALS-UYANG-DICAB-UT000';
const NAMA = 'HP contoh';
const API = 'https://api.cafeisekai.stream';
const BRANKAS = 'reeloff_viewer_key';

const files = `(() => {
  const row = (i) => ({
    id: String(i), uri: 'https://archive.org/download/lokal/m00' + (i + 2) + '.jpg',
    name: 'Gambar di HP ' + i + '.jpg', folder: '/storage/emulated/0/Download/ReelOFF/Gambar',
    size: 1000, width: 720, height: 1280, duration: null, date: Date.UTC(2026, 11, 20 - i),
    mime: 'image/jpeg',
  });
  return {
    hasAllFilesAccess: () => true, canInstall: () => true, dirSize: async () => 0,
    list: async () => [], queryMedia: async () => [row(1), row(2)], setPrivacy: async () => {},
    readClipboard: async () => window.__salin || '',
  };
})()`;

// Server menurut kontrak. `wajib` = "Wajibkan kunci" menyala.
const server =
  (state) =>
  async ({ path, key }) => {
    if (state.gangguan) return state.gangguan;
    if (state.lambat?.[key]) await new Promise((r) => setTimeout(r, state.lambat[key]));
    const ok = key === BENAR;
    if (path === '/v1/viewer' && ok)
      return { status: 200, json: { name: NAMA, required: !!state.wajib } };
    if (path === '/v1/viewer' || (state.wajib && !ok))
      return {
        status: 401,
        json: { error: 'ditolak', reason: key ? 'invalid' : 'missing', required: true },
      };
    return undefined; // daftar seperti biasa
  };

const rec = (key, ago = 0) => ({
  key,
  source: key.startsWith('local-') ? 'local' : 'cloud',
  kind: 'image',
  filename: `Catatan ${key}.jpg`,
  thumb: `https://archive.org/download/tiruan/${key}_p.webp`,
  width: 1080,
  height: 1920,
  savedAt: Date.now() - ago,
});
const keys = ['m001', 'local-1', 'm002'];
const DATA = {
  '@reeloff_collections_v1': JSON.stringify({
    v: 1,
    collections: [
      { id: 'liked', name: 'Disukai', builtin: true, keys },
      { id: 'c-a', name: 'Hanya online', keys: ['m002'] },
    ],
    records: Object.fromEntries(keys.map((k) => [k, rec(k)])),
  }),
  '@reeloff_history_v1': JSON.stringify([rec('m001'), rec('local-1', 1000), rec('m002', 2000)]),
};
// Daftar yang sudah pernah tersinkron, dan kunci yang sudah tersimpan.
const table = { media: 'media', folder: 'folders', label: 'labels' };
const db = { v: 1, rev: 1, id: 'z', base: syncPage.base, media: {}, folders: {}, labels: {} };
for (const it of syncPage.items) db[table[it.t]][it.id] = it;
const tersimpan = (key) => `
  window.__berkas = { 'file:///document/reeloff-cloud.json': ${JSON.stringify(JSON.stringify(db))} };
  ${key ? `sessionStorage.getItem('${BRANKAS}') ?? sessionStorage.setItem('${BRANKAS}', ${JSON.stringify(JSON.stringify({ key, name: NAMA }))});` : ''}`;

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const seen = (page, text) =>
  page.getByText(text, { exact: false }).first().waitFor({ timeout: 6000 });
const gone = async (page, text) =>
  assert.equal(await page.getByText(text, { exact: false }).count(), 0, `masih tampil: ${text}`);
const isian = (page) => page.getByRole('textbox', { name: 'Kunci koleksi' });
const brankas = (page) => page.evaluate((k) => sessionStorage.getItem(k), BRANKAS);
const ls = (page, k) => page.evaluate((n) => localStorage.getItem(n), k);
const feedTampil = (page) =>
  page.getByText('Video Mendatar', { exact: false }).first().waitFor({ timeout: 8000 });

/** Kunci hanya boleh sampai ke dua alamat, dan tidak pernah tersimpan di luar brankas. */
async function aman(page) {
  for (const [url, value] of page.withKey) {
    assert.ok([`${API}/v1/sync`, `${API}/v1/viewer`].includes(url), `kunci terkirim ke ${url}`);
    assert.match(value, /^Bearer CONTO/i);
  }
  const semua = await page.evaluate(
    () =>
      JSON.stringify({ ...localStorage }) +
      JSON.stringify(window.__berkas || {}) +
      document.body.innerText
  );
  for (const k of [BENAR, LAMA])
    assert.ok(!semua.toUpperCase().includes(k), 'kunci tersimpan di tempat lain');
}

export default async ({ open, shot }) => {
  // 1. Server versi lama (404), tanpa kunci: persis seperti sebelumnya.
  let page = await open({ first: 'm001', files, storage: DATA });
  await feedTampil(page);
  assert.ok(!page.asked.includes(`${API}/v1/viewer`));
  assert.ok(page.asked.some((u) => u.startsWith('https://archive.org/')));
  assert.deepEqual(page.withKey, []);
  await tab(page, 'Pengaturan').click();
  await seen(page, 'Belum diisi');
  await shot(page, 'kunci-pengaturan-kosong');
  await btn(page, 'Kunci koleksi').click();
  await isian(page).fill(BENAR);
  await btn(page, 'Simpan').last().click();
  await seen(page, 'Server belum memakai kunci');
  await shot(page, 'kunci-server-lama');
  assert.equal(await brankas(page), null);
  assert.equal(await ls(page, '@reeloff_cloud_lock'), null);
  await page.context().close();

  // 2. Server baru, belum diwajibkan: tidak ada yang mengganggu. Isi, ganti, lalu hapus kunci.
  const longgar = {};
  page = await open({
    first: 'm001',
    files,
    storage: DATA,
    server: server(longgar),
    theme: 'light',
  });
  await feedTampil(page);
  await gone(page, 'terkunci');
  await tab(page, 'Pengaturan').click();
  await btn(page, 'Kunci koleksi').click();
  await seen(page, 'Isi kunci dari pemilik koleksi');
  await btn(page, 'Tempel').click();
  await seen(page, 'Belum ada teks yang disalin');
  await page.evaluate((k) => (window.__salin = `  ${k.toLowerCase()}\n`), LAMA);
  await btn(page, 'Tempel').click();
  assert.equal(await isian(page).inputValue(), LAMA.toLowerCase());
  await btn(page, 'Simpan').last().click();
  await seen(page, 'Kunci ini salah atau sudah dicabut');
  await shot(page, 'kunci-salah');
  assert.equal(await brankas(page), null);
  longgar.gangguan = { status: 503, json: {} };
  await btn(page, 'Simpan').last().click();
  await seen(page, 'Belum bisa mengecek kunci');
  longgar.gangguan = 'putus';
  await btn(page, 'Simpan').last().click();
  await seen(page, 'Belum bisa mengecek kunci');
  assert.equal(await brankas(page), null);
  longgar.gangguan = null;
  await isian(page).fill(BENAR);
  await page.evaluate(() => (window.__brankasRusak = true));
  await btn(page, 'Simpan').last().click();
  await seen(page, 'Kunci tidak bisa disimpan di HP ini');
  await page.evaluate(() => (window.__brankasRusak = false));
  await btn(page, 'Simpan').last().click();
  await seen(page, `Kunci tersimpan · ${NAMA}`);
  await page.waitForTimeout(400);
  await shot(page, 'kunci-pengaturan-terisi');
  assert.deepEqual(JSON.parse(await brankas(page)), { key: BENAR, name: NAMA });
  await btn(page, 'Kunci koleksi').click();
  await seen(page, `Kunci “${NAMA}” tersimpan`);
  assert.equal(await isian(page).inputValue(), ''); // kunci lama tidak diperlihatkan
  await shot(page, 'kunci-ganti-hapus');
  await page.getByText('Hapus kunci', { exact: true }).click();
  await seen(page, 'Hapus kunci koleksi?');
  await page.waitForTimeout(300);
  await shot(page, 'kunci-hapus');
  await page.getByText('Hapus kunci', { exact: true }).last().click();
  await seen(page, 'Belum diisi');
  assert.equal(await brankas(page), null);
  await tab(page, 'Beranda').click();
  await feedTampil(page);
  await aman(page);
  await page.context().close();

  // 3. Diwajibkan, tanpa kunci: ajakan mengisi, bukan galat jaringan. Tab Lokal tetap jalan.
  for (const theme of ['dark', 'light']) {
    page = await open({
      first: 'm001',
      files,
      storage: DATA,
      server: server({ wajib: true }),
      init: tersimpan(),
      theme,
    });
    await seen(page, 'Koleksi terkunci');
    await gone(page, 'Periksa internet');
    await gone(page, 'Video Mendatar');
    await shot(page, `kunci-feed-kosong-${theme}`);
    await btn(page, 'Cari').click();
    await seen(page, 'Koleksi terkunci');
    await page.waitForTimeout(300);
    await shot(page, `kunci-cari-${theme}`);
    await btn(page, 'Kembali').last().click();
    await tab(page, 'Disukai').click();
    await seen(page, '2 media disembunyikan');
    await seen(page, '1 media');
    assert.equal(await page.locator('img[src*="m001_p"], [style*="m001_p"]').count(), 0);
    await shot(page, `kunci-disukai-${theme}`);
    await tab(page, 'Lokal').click();
    await seen(page, 'Gambar di HP');
    if (theme === 'dark') await shot(page, 'kunci-lokal');
    await tab(page, 'Koleksi').click();
    await seen(page, 'Hanya online');
    await btn(page, 'Hanya online').click();
    await seen(page, 'Koleksi terkunci');
    await page.waitForTimeout(300);
    await shot(page, `kunci-koleksi-${theme}`);
    await aman(page);
    await page.context().close();
  }

  // 4. Ajakan di Feed sampai koleksinya terbuka.
  page = await open({ first: 'm001', files, server: server({ wajib: true }) });
  await btn(page, 'Isi kunci').click();
  await page.waitForTimeout(300);
  await isian(page).fill(BENAR);
  await shot(page, 'kunci-isi-dari-feed');
  await btn(page, 'Simpan').last().click();
  await feedTampil(page);
  await seen(page, `Kunci tersimpan · ${NAMA}`);
  await shot(page, 'kunci-feed-terbuka');
  assert.equal(await ls(page, '@reeloff_cloud_lock'), null);
  // Foto kreator, gambar, dan video diminta tanpa kunci.
  await page.waitForTimeout(800);
  assert.ok(page.asked.some((u) => u.startsWith('https://archive.org/')));
  assert.ok(page.asked.some((u) => u.startsWith(`${API}/v1/avatar/`)));
  assert.ok(page.withKey.length >= 2);
  await aman(page);
  await page.context().close();

  // 5. Kunci dicabut: koleksi tersimpan disembunyikan, tidak ada yang dihapus.
  const cabut = { wajib: true };
  page = await open({
    first: 'm001',
    files,
    storage: DATA,
    server: server(cabut),
    init: tersimpan(LAMA),
  });
  await seen(page, 'Kunci tidak berlaku');
  await gone(page, 'Video Mendatar');
  await shot(page, 'kunci-dicabut-feed');
  await tab(page, 'Pengaturan').click();
  await seen(page, 'Tidak berlaku');
  await shot(page, 'kunci-dicabut-pengaturan');
  await btn(page, 'Riwayat tontonan').click();
  await seen(page, 'Catatan local-1');
  await gone(page, 'Catatan m001');
  await seen(page, '2 media disembunyikan');
  await page.waitForTimeout(300);
  await shot(page, 'kunci-dicabut-riwayat');
  await btn(page, 'Kembali').last().click();
  // Dibuka lagi tanpa internet: tetap tertutup.
  cabut.gangguan = 'putus';
  await page.reload();
  await seen(page, 'Kunci tidak berlaku');
  await page.waitForTimeout(800);
  await gone(page, 'Video Mendatar');
  for (const [k, v] of Object.entries(DATA)) assert.equal(await ls(page, k), v, k);
  assert.ok(await page.evaluate(() => window.__berkas['file:///document/reeloff-cloud.json']));
  // Kunci benar: semuanya kembali.
  cabut.gangguan = null;
  await btn(page, 'Ganti kunci').click();
  await seen(page, `Kunci “${NAMA}” sudah tidak berlaku`);
  await isian(page).fill(BENAR);
  await btn(page, 'Simpan').last().click();
  await feedTampil(page);
  await tab(page, 'Disukai').click();
  await seen(page, '3 media');
  await gone(page, 'disembunyikan');
  await aman(page);
  await page.context().close();

  // 6. Internet putus atau server galat: koleksi yang tersimpan tetap tampil.
  for (const gangguan of [
    'putus',
    { status: 500, json: { reason: 'invalid' } },
    { status: 401, json: {} },
  ]) {
    page = await open({
      first: 'm001',
      files,
      server: server({ wajib: true, gangguan }),
      init: tersimpan(BENAR),
    });
    await feedTampil(page);
    await gone(page, 'terkunci');
    await gone(page, 'tidak berlaku');
    assert.equal(await ls(page, '@reeloff_cloud_lock'), null);
    await page.context().close();
  }

  // 7. Dicabut selagi menonton: yang dari server keluar dari pemutar, yang di HP tetap.
  const mulai = async () => {
    const state = { wajib: false };
    const p = await open({
      first: 'm001',
      files,
      storage: DATA,
      server: server(state),
      init: tersimpan(LAMA),
    });
    const cabutKunci = async () => {
      state.wajib = true;
      await p.evaluate(() => {
        const now = Date.now;
        Date.now = () => now() + 3_600_000;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await p.waitForTimeout(1500);
      assert.equal(await ls(p, '@reeloff_cloud_lock'), 'invalid');
    };
    return [p, cabutKunci];
  };
  const video = (p) => p.getByRole('button', { name: /^Video Tegak/ }).last();
  let cabutKunci;
  [page, cabutKunci] = await mulai();
  await tab(page, 'Disukai').click();
  await video(page).click();
  await page.waitForTimeout(700);
  await cabutKunci();
  await seen(page, 'Gambar di HP 1');
  await gone(page, 'Video Tegak');
  await page.context().close();
  // Isinya hanya dari server: pemutarnya menutup sendiri.
  [page, cabutKunci] = await mulai();
  await tab(page, 'Koleksi').click();
  await btn(page, 'Hanya online').click();
  await video(page).click();
  await page.waitForTimeout(700);
  assert.equal(await btn(page, 'Kembali').count(), 2);
  await cabutKunci();
  assert.equal(await btn(page, 'Kembali').count(), 1);
  await gone(page, 'Video Tegak');
  await seen(page, 'Kunci tidak berlaku');
  await shot(page, 'kunci-dicabut-saat-menonton');
  await page.context().close();
  // Halaman kreator yang sedang terbuka.
  [page, cabutKunci] = await mulai();
  await btn(page, 'Kreator').first().click();
  await seen(page, 'Putar semua');
  await cabutKunci();
  await gone(page, 'Putar semua');
  await seen(page, 'Kunci tidak berlaku');
  await shot(page, 'kunci-dicabut-kreator');
  await page.context().close();

  // 8. Jawaban lambat untuk kunci lama tidak mengunci kunci yang baru.
  page = await open({
    first: 'm001',
    files,
    server: server({ wajib: true, lambat: { [LAMA]: 4000 } }),
    init: tersimpan(LAMA),
  });
  await tab(page, 'Pengaturan').click();
  await btn(page, 'Kunci koleksi').click();
  await isian(page).fill(BENAR);
  await btn(page, 'Simpan').last().click();
  await seen(page, `Kunci tersimpan · ${NAMA}`);
  await page.waitForTimeout(4500);
  assert.equal(await ls(page, '@reeloff_cloud_lock'), null);
  assert.equal(page.withKey.filter(([u]) => u.endsWith('/v1/sync')).at(-1)[1], `Bearer ${BENAR}`);
  await tab(page, 'Beranda').click();
  await feedTampil(page);
  await page.context().close();
};
