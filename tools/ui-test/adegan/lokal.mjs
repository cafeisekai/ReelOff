// Tab Lokal: tanpa izin, folder kosong, feed berisi, daftar folder, dan isi folder.
import assert from 'node:assert/strict';

// Modul Android tiruan. Alamat file diarahkan ke media tiruan yang dilayani potret.mjs.
const files = (filled) => `(() => {
  const root = '/storage/emulated/0/Download/ReelOFF';
  window.__isi = ${filled};
  const rows = Array.from({ length: 11 }, (_, i) => {
    const video = i === 0;
    const id = 'm' + String(i + 1).padStart(3, '0');
    return {
      id: String(i + 1),
      uri: 'https://archive.org/download/lokal/' + id + (video ? '.mp4' : '.jpg'),
      name: (video ? 'Rekaman contoh' : 'Gambar contoh ' + i) + (video ? '.mp4' : '.jpg'),
      folder: root + (video ? '/Video' : '/Gambar'),
      size: 1000 + i,
      width: video ? 1280 : 720,
      height: video ? 720 : 1280,
      duration: video ? 41 : null,
      date: Date.UTC(2026, 11, 20 - i),
      mime: video ? 'video/mp4' : 'image/jpeg',
    };
  });
  return {
    hasAllFilesAccess: () => false,
    canInstall: () => true,
    dirSize: async () => 0,
    list: async () => [],
    queryMedia: async () => (window.__isi ? rows : []),
    setPrivacy: async (mode, poster) => (window.__privasi = [mode, poster]),
  };
})()`;

const lokal = (page) => page.getByText('Lokal', { exact: true }).first().click();

export default async ({ open, shot }) => {
  // Tanpa izin, lalu izin diberikan.
  let page = await open({ files: files(false), init: 'window.__izin = false' });
  await lokal(page);
  await page.getByText('Beri izin').waitFor();
  await shot(page, 'lokal-tanpa-izin');
  await page.evaluate(() => (window.__izin = true));
  await page.getByText('Beri izin').click();
  await page.getByText('Pilih folder').waitFor();

  // Folder kosong, daftar folder, isi folder (terang dan gelap).
  for (const theme of ['dark', 'light']) {
    page = await open({ theme, files: files(false) });
    await lokal(page);
    await page.getByText('Pilih folder').waitFor();
    if (theme === 'dark') await shot(page, 'lokal-kosong');
    await page.getByText('Pilih folder').click();
    await page.getByText('Tambah folder').waitFor();
    await shot(page, `lokal-daftar-folder-${theme}`);
    await page.evaluate(() => (window.__isi = true));
    await page.getByText('Internal/Download/ReelOFF').click();
    await page.getByTestId('media-cell').first().waitFor();
    assert.equal(await page.getByTestId('media-cell').count(), 11);
    await page.waitForTimeout(600);
    await shot(page, `lokal-folder-${theme}`);
    await page.getByLabel('Tampilkan sebagai daftar').click();
    await page.waitForTimeout(400);
    await shot(page, `lokal-folder-daftar-${theme}`);
  }

  // Feed berisi.
  page = await open({ files: files(true) });
  await lokal(page);
  await page.waitForTimeout(2500);
  await shot(page, 'lokal-feed');
  assert.equal((await page.evaluate(() => window.__privasi))[0], 'blur');
};
