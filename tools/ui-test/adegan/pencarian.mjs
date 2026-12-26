// Pencarian: tiga keadaan, aturan ketik, chip label, lembar saringan, dan putar dari kartu.
import assert from 'node:assert/strict';

// Membaca navigasi lewat pohon React, supaya adegan tidak bergantung pada tombol layar lain.
const nav = (page, name, params) =>
  page.evaluate(
    ([name, params]) => {
      const root = document.getElementById('root');
      const key = Object.keys(root).find((k) => k.startsWith('__reactContainer'));
      const todo = [root[key]];
      while (todo.length) {
        const f = todo.pop();
        const v = f.memoizedProps?.value;
        if (v?.open && v.stack) {
          if (name) v.open(name, params);
          const top = v.stack[v.stack.length - 1];
          return top && { name: top.name, ...top.params };
        }
        if (f.sibling) todo.push(f.sibling);
        if (f.child) todo.push(f.child);
      }
      throw new Error('navigasi tidak ditemukan');
    },
    [name, params]
  );

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const page = await open({ theme, first: 'm001' });
    await nav(page, 'search', {});
    const box = page.getByLabel('Kotak cari');
    const cards = page.getByTestId('media-cell');
    const group = page.getByText('Pemeran', { exact: true });
    const nothing = page.getByText('Tidak ada yang cocok');
    // Buang fokus sebelum memotret: garis fokus bawaan peramban tidak ada di HP.
    const snap = async (name) => {
      await box.evaluate((el) => el.blur());
      await shot(page, `pencarian-${name}-${theme}`);
    };
    const type = async (text) => {
      await box.fill(text);
      await page.waitForTimeout(450);
    };

    await group.waitFor();
    assert.equal(await box.evaluate((el) => el === document.activeElement), false);
    await snap('awal');

    await type('co');
    assert.equal(await group.isVisible(), true, '2 huruf tetap chip');
    assert.equal(await cards.count(), 0);

    await type('#ta');
    await page.getByRole('button', { name: /#Kota/ }).waitFor();
    await snap('label');

    await type('con');
    assert.ok((await cards.count()) > 0, '3 huruf menampilkan grid');
    await type('contoh');
    await snap('hasil');

    // Label terpilih + kata.
    await type('');
    await page.getByRole('button', { name: /^#2D/ }).click();
    await page.getByRole('button', { name: 'Hapus label #2D' }).waitFor();
    assert.ok((await cards.count()) > 0, 'label terpilih tanpa kata menampilkan grid');
    await type('contoh');
    await snap('terpilih');

    await page.getByRole('button', { name: 'Saring label' }).click();
    await page.getByText('Saring label', { exact: true }).waitFor();
    await shot(page, `pencarian-lembar-${theme}`);
    await page.getByRole('button', { name: /^🇯🇵 Jepang/ }).click();
    await page.getByRole('button', { name: 'Selesai' }).click();
    await page.getByRole('button', { name: 'Hapus label 🇯🇵 Jepang' }).waitFor();

    await type('zzzz');
    await nothing.waitFor();
    await snap('kosong');
    await page.getByRole('button', { name: 'Hapus saringan' }).click();
    await group.waitFor();

    await type('花');
    await nothing.waitFor();

    // Tipe dan urutan, lalu putar mulai dari kartu kedua.
    await type('serial');
    assert.equal(await cards.count(), 1, 'playlist satu kartu');
    await page.getByRole('button', { name: 'GIF', exact: true }).click();
    await nothing.waitFor();
    await page.getByRole('button', { name: 'Semua', exact: true }).click();
    await type('contoh');
    await page.getByRole('tab', { name: 'A-Z' }).click();
    await page.waitForTimeout(200);
    await cards.nth(1).click();
    await page.waitForTimeout(500);
    const top = await nav(page);
    assert.equal(top.name, 'player');
    // Folder tiruan bernama "Contoh", jadi semua media cocok: 24 tunggal + 12 part playlist.
    assert.equal(top.items.length, 38);
    assert.equal(top.startId, top.items[1].id);
    assert.equal(top.title, 'Hasil · 27');
    await page.context().close();
  }

  // Parameter awal dari tagar dan halaman lain.
  const page = await open({ theme: 'light', first: 'm001' });
  await nav(page, 'search', { none: 'actor' });
  await page.getByRole('button', { name: 'Hapus label Tanpa kreator' }).waitFor();
  await nav(page, 'search', { labelId: 1 });
  await page.getByRole('button', { name: 'Hapus label 🇯🇵 Jepang' }).waitFor();
};
