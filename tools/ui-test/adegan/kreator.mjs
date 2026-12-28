// Kreator: deretan kotak di Pencarian, daftar "#", halaman seperti Pemeran, dan data lama.
import assert from 'node:assert/strict';

import { syncPage } from '../data.mjs';

const search = (page) => page.getByLabel('Cari', { exact: true }).first().click();

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const page = await open({ theme, first: 'm002' });
    await search(page);
    const row = page.getByTestId('deretan-kreator');
    await row.waitFor();
    // Kreator tepat di bawah Pemeran.
    const people = await page.getByTestId('deretan-pemeran').boundingBox();
    assert.ok((await row.boundingBox()).y > people.y + people.height);
    await page.waitForTimeout(600);
    await shot(page, `kreator-cari-${theme}`);

    const box = page.getByLabel('Kotak cari');
    await box.fill('#senja');
    await page.waitForTimeout(700);
    await box.fill('#studio');
    await page.getByText('Nama lain: Senja Studio').waitFor();
    await page.waitForTimeout(500);
    await box.evaluate((el) => el.blur());
    await shot(page, `kreator-pagar-${theme}`);
    await box.fill('');

    await row.getByRole('button', { name: /^Kreator Senja, / }).click();
    await page.getByText('Nama lain: Senja Studio').waitFor();
    await page.waitForTimeout(900);
    await shot(page, `kreator-halaman-${theme}`);
    assert.equal(page.photos.filter((p) => p.endsWith('/asli')).length, 0);
    // Tab pertamanya Pemeran; ketuk membuka halaman pemeran, yang tetap punya tab Semua.
    assert.equal(await page.getByRole('tab', { name: 'Semua', exact: true }).count(), 0);
    const cast = page.getByTestId('pemeran-kreator');
    await cast.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(page, `kreator-pemeran-${theme}`);
    await cast.getByRole('button').first().click();
    await page.getByRole('tab', { name: 'Semua', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Kembali', exact: true }).last().click();
    await page.waitForTimeout(400);
    await page.getByLabel('Buka foto 1').click();
    await page.waitForTimeout(700);
    assert.deepEqual(
      page.photos.filter((p) => p.endsWith('/asli')),
      ['foto4/asli']
    );
    await page.context().close();
  }

  // Server lama: `avatar` saja (Studio Awan), tanpa foto (Tanpa Foto), dan "Tanpa kreator".
  const items = syncPage.items.map((i) => (i.type === 'actor' ? { ...i, person: null } : i));
  const sync = { ...syncPage, items };
  for (const [first, name] of [
    ['m001', 'avatar'],
    ['m003', 'tanpa-foto'],
    ['m005', 'tidak-ada'],
  ]) {
    const page = await open({ first, sync });
    await page.getByRole('button', { name: 'Kreator', exact: true }).first().click();
    await page.getByText('Putar semua').waitFor();
    await page.waitForTimeout(700);
    assert.equal(await page.getByText('Nama lain', { exact: false }).count(), 0);
    assert.equal(page.photos.length, 0);
    await shot(page, `kreator-lama-${name}`);
    await page.context().close();
  }
};
