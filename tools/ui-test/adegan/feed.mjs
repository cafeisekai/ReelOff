// Feed: semua keadaan yang wajib dipotret, dan ketukan yang membuka layar lain.
import assert from 'node:assert/strict';

const wait = (page, ms = 500) => page.waitForTimeout(ms);
const tap = async (page, name, role = 'button') => {
  await page.getByRole(role, { name, exact: true }).first().click();
  await wait(page);
};
/** Menahan lalu menggeser dari titik (x, y); `during` dipanggil selagi jari masih menempel. */
async function drag(page, x, y, toX, during) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move((x + toX) / 2, y, { steps: 4 });
  await page.mouse.move(toX, y, { steps: 4 });
  await wait(page, 200);
  await during?.();
  await page.mouse.up();
  await wait(page);
}

export default async ({ open, shot }) => {
  // Video mendatar, chip, seek, mode fokus, menu.
  let page = await open({ first: 'm001' });
  await wait(page, 800);
  await shot(page, 'feed-mendatar');
  assert.equal(await page.getByText('Layar penuh').count(), 1);
  const seek = await page.getByTestId('seek').boundingBox();
  assert.equal(seek.height, 24);
  const y = seek.y + seek.height - 2;
  await drag(page, 120, y, 210, async () => {
    await shot(page, 'feed-seek-garis');
    assert.equal(await page.getByTestId('seek-clock').count(), 1);
    assert.equal(await page.getByText('Layar penuh').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Suka' }).count(), 0);
  });
  assert.equal(await page.getByTestId('seek-clock').count(), 0);
  // Posisi diterapkan saat dilepas: kira-kira di tengah (41 detik).
  const at = await page.evaluate(() => document.querySelector('video')?.currentTime);
  assert.ok(at > 14 && at < 30, `posisi ${at}`);
  await drag(page, 80, 300, 220, () => shot(page, 'feed-seek-geser'));
  await tap(page, 'Menu');
  await shot(page, 'feed-menu');
  await page.getByRole('button', { name: 'Info file' }).click();
  await wait(page);
  await shot(page, 'feed-info');
  await tap(page, 'Tutup');
  await page.mouse.move(150, 300);
  await page.mouse.down();
  await wait(page, 700);
  await page.mouse.up();
  await wait(page);
  await shot(page, 'feed-fokus');
  assert.equal(await page.getByRole('tab', { name: 'Lokal' }).count(), 0);
  await page.context().close();

  // Dijeda: tombol rasio di atas foto kreator, segaris, dan tidak menindihnya.
  for (const [first, name] of [
    ['m002', 'feed-jeda'],
    ['m006', 'feed-jeda-daftar-putar'],
  ]) {
    page = await open({ first });
    await wait(page, 800);
    // Peramban kadang menahan putar otomatis: ketukan pertama memutar, berikutnya menjeda.
    for (let i = 0; i < 3 && !(await page.getByLabel('Ganti rasio').count()); i++) {
      await page.mouse.click(150, 340);
      await wait(page, 1200);
    }
    const ratio = await page.getByLabel('Ganti rasio').boundingBox();
    const photo = await page.getByRole('button', { name: 'Kreator' }).first().boundingBox();
    const gap = photo.y - (ratio.y + ratio.height);
    assert.ok(gap >= 8 && gap <= 20, `jarak ${gap}`);
    assert.ok(Math.abs(ratio.x + ratio.width / 2 - photo.x - photo.width / 2) < 1, 'segaris');
    await shot(page, name);
    await page.context().close();
  }

  // Suka memunculkan titik di Disukai; tagar dan foto kreator membuka layar.
  page = await open({ first: 'm002' });
  await wait(page);
  await shot(page, 'feed-tegak');
  assert.equal(await page.getByText('Layar penuh').count(), 0);
  await tap(page, 'Suka');
  await tap(page, 'Simpan');
  await shot(page, 'feed-simpan');
  await page.context().close();

  page = await open({ first: 'm002' });
  await tap(page, 'Suka');
  assert.ok((await page.getByRole('tab', { name: 'Disukai' }).getByTestId('dot').count()) === 1);
  await shot(page, 'feed-dot-disukai');
  await tap(page, 'Disukai', 'tab');
  await shot(page, 'feed-tab-disukai-gelap');
  await tap(page, 'Feed', 'tab');
  await page.getByText('#3D', { exact: true }).last().click();
  await wait(page);
  await shot(page, 'feed-ke-cari');
  // Feed yang tertutup layar lain tidak memutar apa pun.
  assert.equal(await page.locator('video').count(), 0);
  await page.context().close();

  page = await open({ first: 'm001' });
  await tap(page, 'Kreator');
  await shot(page, 'feed-ke-kreator');
  await page.context().close();

  page = await open({ theme: 'light', first: 'm001' });
  await tap(page, 'Disukai', 'tab');
  await shot(page, 'feed-tab-disukai-terang');
  await page.context().close();

  // Gambar besar dengan tombol HD.
  page = await open({ first: 'm003' });
  await shot(page, 'feed-gambar-hd');
  await tap(page, 'HD');
  await wait(page);
  await shot(page, 'feed-gambar-hd-aktif');
  await page.context().close();

  // Tagar panjang: tertutup dan terbuka.
  page = await open({ first: 'm004' });
  await wait(page);
  await shot(page, 'feed-tagar-tertutup');
  await page.getByRole('button', { name: '… lainnya' }).click();
  await wait(page);
  await shot(page, 'feed-tagar-terbuka');
  assert.equal(await page.getByTestId('tag-panel').count(), 1);
  await page.mouse.click(150, 200);
  await wait(page);
  assert.equal(await page.getByTestId('tag-panel').count(), 0);
  await page.context().close();

  page = await open({ first: 'm005' });
  await wait(page);
  await shot(page, 'feed-tanpa-kreator');
  await page.context().close();

  // Daftar putar: kotak di feed, layar pemutar, daftar part.
  page = await open({ first: 'm006' });
  await wait(page);
  await shot(page, 'feed-daftar-putar');
  await page.getByText('Daftar Putar • 12 media').click();
  await wait(page, 1200);
  await shot(page, 'feed-pemutar');
  // Urutan DOM: kotak feed (tertutup), lalu kotak part pertama di pemutar.
  await page.getByText('Daftar Putar • 12 media').nth(1).click();
  await wait(page);
  await shot(page, 'feed-pemutar-part');
  // Part 2: di web, scroll-snap menahan lompatan lebih dari satu halaman, dan fokus yang kembali
  // ke kotak setelah lembar ditutup menggeser posisi sedikit. Cukup diperiksa halamannya.
  await page.getByText('Part 2 / 12', { exact: true }).click();
  await wait(page, 1500);
  const tops = await page.evaluate(() =>
    [...document.querySelectorAll('div')]
      .filter((d) => d.scrollTop > 0)
      .map((d) => Math.round(d.scrollTop / d.clientHeight))
  );
  assert.deepEqual(tops, [1]);
  await tap(page, 'Kembali');
  await shot(page, 'feed-kembali');
  assert.equal(page.syncCount, 1);
  await page.context().close();

  page = await open({ first: 'm018' });
  await wait(page);
  await shot(page, 'feed-gif');
  await page.context().close();

  // Unduhan berjalan: permintaan ukuran file ditahan supaya statusnya tetap berjalan.
  page = await open({ first: 'm001' });
  await page.route('https://archive.org/**', (r) =>
    r.request().headers().range === 'bytes=0-0' ? undefined : r.fallback()
  );
  await tap(page, 'Menu');
  await page.getByRole('button', { name: /Unduh$/ }).click();
  await wait(page, 800);
  await shot(page, 'feed-unduhan-berjalan');
  await page.getByRole('button', { name: /^Unduhan \d+%$/ }).click();
  await wait(page);
  await shot(page, 'feed-ke-unduhan');
  await page.context().close();

  // Memuat gagal dan daftar kosong.
  page = await open({
    init: `const f = window.fetch;
      window.fetch = (u, o) => String(u.url || u).includes('/v1/sync')
        ? Promise.reject(new Error('putus')) : f(u, o);`,
  });
  await shot(page, 'feed-gagal');
  await page.context().close();
  page = await open({
    sync: { head: 1, base: '', more: false, next: { rev: 1, id: 'z' }, items: [] },
  });
  await shot(page, 'feed-kosong');
  await page.context().close();
};
