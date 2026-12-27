// Playlist berisi gambar saja tampil sebagai album: titik untuk album pendek, scrubber untuk
// 9 gambar atau lebih. Datanya dari server tiruan (m037 = 4 gambar, m041 = 12 gambar).
import assert from 'node:assert/strict';

export default async ({ open, shot }) => {
  for (const [first, n] of [
    ['m037', 4],
    ['m041', 12],
  ]) {
    const page = await open({ first });
    const title = page.getByText(`Album ${n}`, { exact: true }).first();
    await title.waitFor();
    assert.equal(await page.getByText('Daftar Putar', { exact: false }).count(), 0);
    await shot(page, `album-${n}`);

    if (n < 9) continue;

    // Loncat lewat scrubber, lalu menu Unduh harus menyebut gambar yang sedang tampil.
    const pill = await page.getByText('1/12', { exact: true }).boundingBox();
    await page.mouse.click(pill.x + 170, pill.y + pill.height / 2);
    await page.waitForTimeout(900);
    const at = Number((await page.getByText(/^\d+\/12$/).textContent()).split('/')[0]);
    assert.ok(at > 1, 'scrubber memindahkan gambar');
    await shot(page, 'album-geser');
    await page.getByLabel('Menu', { exact: true }).click();
    await page.getByText('Unduh', { exact: true }).click();
    await page.getByText(`Slide ${at} dari 12`).waitFor();
    await page.waitForTimeout(500);
    await shot(page, 'album-unduh');
  }

  // Halaman kreator: satu ubin per album.
  const page = await open({ first: 'm037' });
  await page.getByLabel('Kreator', { exact: true }).first().click();
  await page.getByText('Kreator Senja').first().waitFor();
  await page.waitForTimeout(900);
  await page.getByRole('tab', { name: 'Gambar', exact: true }).click();
  await page.waitForTimeout(400);
  assert.equal(await page.getByLabel('Album 4', { exact: true }).count(), 1);
  assert.equal(await page.getByLabel('Album 12', { exact: true }).count(), 1);
  await shot(page, 'album-kreator');
  await page.getByLabel('Album 12', { exact: true }).click();
  await page.waitForTimeout(900);
  await shot(page, 'album-pemutar');
};
