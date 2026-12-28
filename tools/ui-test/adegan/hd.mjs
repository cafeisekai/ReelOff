// Tombol HD: ukuran asli, persen zoom, dan 1:1. Pembaca per bagian hanya ada di Android, jadi di
// sini yang diuji hitungan dan tampilannya; pikselnya diuji di tools/uji-perangkat.
import assert from 'node:assert/strict';

import { syncPage } from '../data.mjs';

const resize = (id, width, height) => ({
  ...syncPage,
  items: syncPage.items.map((i) => (i.id === id ? { ...i, width, height } : i)),
});
const scaleOf = (page) =>
  page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll('div')].map((d) => {
        const m = /matrix\(([\d.]+), 0, 0/.exec(getComputedStyle(d).transform);
        return m ? Number(m[1]) : 1;
      })
    )
  );

export default async ({ open, shot }) => {
  // Layar uji 824 piksel lebar: 1:1 untuk gambar 2600 piksel = 2600 / 824.
  let page = await open({ first: 'm003', sync: resize('m003', 2600, 4000) });
  await page.getByLabel('HD', { exact: true }).click();
  await page.getByText('2600 × 4000 · 32%').waitFor();
  await page.getByLabel('Zoom 1 banding 1').click();
  await page.getByText('2600 × 4000 · 100%').waitFor();
  await page.waitForTimeout(600);
  assert.ok(Math.abs((await scaleOf(page)) - 2600 / 824) < 0.01, `${await scaleOf(page)}`);
  await page.waitForTimeout(4000);
  await shot(page, 'hd-satu-banding-satu');
  await page.getByLabel('Kembali ke ukuran layar').click();
  await page.waitForTimeout(800);
  assert.ok(Math.abs((await scaleOf(page)) - 1) < 0.01);
  assert.equal(await page.getByText('2600 × 4000', { exact: false }).count(), 0);
  await page.context().close();

  // Terlalu besar untuk cara cadangan: tetap tampil, tetapi 1:1 tidak dijanjikan.
  page = await open({ first: 'm003', sync: resize('m003', 15360, 8640) });
  await page.getByLabel('HD', { exact: true }).click();
  await page.getByText('15360 × 8640', { exact: false }).waitFor();
  assert.equal(await page.getByLabel('Zoom 1 banding 1').count(), 0);
  await shot(page, 'hd-siap');
  await page.context().close();

  // Ketuk dua kali: 75% lebih besar di titik itu, lalu kembali. Tidak menyukai gambarnya.
  page = await open({ first: 'm003', sync: resize('m003', 2600, 4000) });
  const twice = async (x, y) => {
    await page.mouse.click(x, y, { clickCount: 2, delay: 20 });
    await page.waitForTimeout(700);
  };
  await twice(120, 300);
  assert.ok(Math.abs((await scaleOf(page)) - 1.75) < 0.01, `${await scaleOf(page)}`);
  await shot(page, 'hd-ketuk-dua-kali');
  await twice(250, 500);
  assert.ok(Math.abs((await scaleOf(page)) - 1) < 0.01);
  assert.equal(await page.getByRole('tab', { name: 'Disukai' }).getByTestId('dot').count(), 0);
  // Dari zoom berapa pun kembali ke ukuran awal.
  await twice(120, 300);
  await page.getByLabel('Zoom 1 banding 1').click();
  await page.waitForTimeout(700);
  assert.ok((await scaleOf(page)) > 3);
  await twice(200, 400);
  assert.ok(Math.abs((await scaleOf(page)) - 1) < 0.01);
  await page.context().close();
};
