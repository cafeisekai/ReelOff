// Pemeran: deretan foto di Pencarian, daftar "#", halaman Pemeran, foto asli, dan data lama.
import assert from 'node:assert/strict';

import { syncPage } from '../data.mjs';

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const page = await open({ theme, first: 'm001' });
    await page.getByLabel('Cari', { exact: true }).first().click();
    const row = page.getByTestId('deretan-pemeran');
    await row.waitFor();
    await page.waitForTimeout(600);
    assert.equal(await page.getByText('🇬🇧 Inggris', { exact: false }).count(), 1);
    assert.equal(await page.getByText('#Narnia', { exact: false }).count(), 1);
    await shot(page, `pemeran-cari-${theme}`);

    const box = page.getByLabel('Kotak cari');
    await box.fill('#lala');
    await page.getByText('Nama lain: Lala').waitFor();
    await box.fill('#a');
    await page.waitForTimeout(700);
    await box.evaluate((el) => el.blur());
    await shot(page, `pemeran-pagar-${theme}`);
    await box.fill('');
    await row.waitFor();

    // Hanya versi kecil dan sedang yang diminta sebelum foto diketuk.
    await page.getByRole('button', { name: /^Pemeran A, / }).click();
    await page.getByText('Nama lain: Lala, Lili').waitFor();
    await page.waitForTimeout(900);
    await shot(page, `pemeran-halaman-${theme}`);
    assert.ok(page.photos.includes('foto1/sedang'));
    assert.equal(page.photos.filter((p) => p.endsWith('/asli')).length, 0);
    await page.getByRole('button', { name: 'Foto 2', exact: true }).click();
    await page.waitForTimeout(700);
    await shot(page, `pemeran-foto-2-${theme}`);
    await page.getByLabel('Buka foto 2').click();
    await page.waitForTimeout(900);
    assert.deepEqual(
      page.photos.filter((p) => p.endsWith('/asli')),
      ['foto2/asli']
    );
    await shot(page, `pemeran-asli-${theme}`);
    await page.getByRole('button', { name: 'Kembali', exact: true }).last().click();
    await page.getByText('Nama lain: Lala, Lili').waitFor();
    await page.context().close();
  }

  // Dari keterangan video; pemeran tanpa foto memakai huruf depan.
  const label = (id, name) => ({ ...syncPage.items.find((i) => i.id === id), name });
  let page = await open({ first: 'm001' });
  await shot(page, 'pemeran-keterangan');
  await page.getByRole('link', { name: '#Pemeran A' }).first().click();
  await page.getByText('Nama lain: Lala, Lili').waitFor();
  await page.context().close();
  page = await open({ first: 'm004' });
  await page.getByRole('button', { name: '… lainnya' }).first().click();
  await page.waitForTimeout(400);
  await shot(page, 'pemeran-keterangan-panjang');
  await page.getByRole('link', { name: '#Pemeran B' }).first().click();
  await page.waitForTimeout(700);
  await shot(page, 'pemeran-tanpa-foto');
  await page.context().close();

  // Server lama: tidak ada `person` dan foto pemeran.
  const old = syncPage.items.map((i) => {
    if (i.t !== 'label' || i.type !== 'character') return i;
    const { person, ...rest } = label(i.id, i.name);
    return { ...rest, avatar: null };
  });
  page = await open({ first: 'm001', sync: { ...syncPage, items: old } });
  await page.getByLabel('Cari', { exact: true }).first().click();
  await page.getByRole('button', { name: /^Pemeran A, / }).click();
  await page.waitForTimeout(700);
  assert.equal(await page.getByText('Nama lain', { exact: false }).count(), 0);
  assert.equal(page.photos.length, 0);
  await shot(page, 'pemeran-server-lama');
};
