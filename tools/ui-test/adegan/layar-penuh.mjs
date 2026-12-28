// Layar penuh: ketuk tidak menjeda, seek per cm, tahan untuk kecepatan, kunci, dan daftar putar.
import assert from 'node:assert/strict';

const wait = (page, ms = 400) => page.waitForTimeout(ms);
const video = (page, prop) =>
  page.evaluate((p) => [...document.querySelectorAll('video')].at(-1)[p], prop);

async function enter(page) {
  await page.getByText('Layar penuh', { exact: true }).click();
  await page.setViewportSize({ width: 915, height: 412 });
  await page.getByTestId('layar-penuh').waitFor();
  // Di web elemen videonya baru dan diam; di Android pemutarnya tetap yang sama.
  await page.evaluate(() => [...document.querySelectorAll('video')].at(-1).play());
  await wait(page, 700);
}
const button = (page, name) =>
  page.getByTestId('layar-penuh').getByRole('button', { name, exact: true });
const visible = (page) =>
  page.getByTestId('fs-kontrol').evaluate((el) => Number(getComputedStyle(el).opacity) > 0.5);
const show = async (page) => {
  if (!(await visible(page))) await page.mouse.click(300, 170);
  await wait(page, 250);
  assert.equal(await visible(page), true);
};

export default async ({ open, shot }) => {
  // Video tunggal.
  let page = await open({ first: 'm001' });
  await wait(page, 600);
  await enter(page);
  await shot(page, 'penuh-kontrol');
  for (const name of ['Sebelumnya', 'Berikutnya', 'Daftar putar'])
    assert.equal(await button(page, name).count(), 0, name);
  // Sembunyi sendiri dalam 2 detik.
  await wait(page, 2200);
  assert.equal(await visible(page), false);
  // Ketuk sekali, dua kali, tiga kali: hanya kontrolnya yang berubah, video tetap jalan.
  await page.mouse.click(300, 170);
  await wait(page, 250);
  assert.equal(await visible(page), true);
  await page.mouse.click(300, 170);
  await wait(page, 250);
  assert.equal(await visible(page), false);
  assert.equal(await video(page, 'paused'), false);
  // Hanya tombolnya yang menjeda.
  await show(page);
  await button(page, 'Jeda').click();
  assert.equal(await video(page, 'paused'), true);
  await wait(page, 2300);
  assert.equal(await visible(page), false);
  await show(page);
  await button(page, 'Putar').click();
  await wait(page);
  assert.equal(await video(page, 'paused'), false);

  // 3 cm (189 dp) = sekitar 30 detik.
  const before = await video(page, 'currentTime');
  await page.mouse.move(300, 170);
  await page.mouse.down();
  await page.mouse.move(313, 170);
  await page.mouse.move(400, 170, { steps: 4 });
  await page.mouse.move(313 + 126, 170, { steps: 4 });
  await wait(page, 150);
  await shot(page, 'penuh-geser');
  await page.mouse.up();
  await wait(page, 200);
  const moved = (await video(page, 'currentTime')) - before;
  assert.ok(moved > 18 && moved < 23, `2 cm = 20 detik, ternyata ${moved}`);

  // Tahan 1,2 detik: kanan cepat, kiri lambat; dilepas kembali normal.
  for (const [x, rate, name] of [
    [760, 1.5, 'cepat'],
    [150, 0.5, 'lambat'],
  ]) {
    await page.mouse.move(x, 200);
    await page.mouse.down();
    await wait(page, 900);
    assert.equal(await page.getByTestId('fs-kecepatan').count(), 0);
    await wait(page, 500);
    assert.equal(await video(page, 'playbackRate'), rate);
    await page.mouse.move(x + 74, 200, { steps: 3 });
    await wait(page, 200);
    assert.equal(await video(page, 'playbackRate'), rate + 1);
    await shot(page, `penuh-${name}`);
    await page.mouse.up();
    await wait(page, 200);
    assert.equal(await video(page, 'playbackRate'), 1);
    assert.equal(await page.getByTestId('fs-kecepatan').count(), 0);
  }

  // Kunci: ketuk hanya menampilkan tombol kunci, separuh tembus pandang.
  await show(page);
  await button(page, 'Kunci layar').click();
  await wait(page, 2400);
  await page.mouse.click(300, 170);
  await wait(page, 300);
  assert.equal(await visible(page), false);
  await shot(page, 'penuh-terkunci');
  const dim = () =>
    button(page, 'Buka kunci').evaluate((el) => Number(getComputedStyle(el.parentElement).opacity));
  assert.ok(Math.abs((await dim()) - 0.5) < 0.05);
  await wait(page, 2200);
  assert.equal(await dim(), 0);
  await page.mouse.click(300, 170);
  await wait(page, 300);
  await button(page, 'Buka kunci').click();
  await wait(page, 300);
  assert.equal(await visible(page), true);

  // Pintasan cepat, hanya untuk sesi ini.
  await button(page, 'Pintasan').click();
  await wait(page);
  await button(page, 'Kecepatan 2x').click();
  await button(page, 'Suara').click();
  await button(page, 'Rasio asli').click();
  await wait(page, 200);
  await shot(page, 'penuh-pintasan');
  assert.deepEqual([await video(page, 'playbackRate'), await video(page, 'muted')], [2, true]);
  await button(page, 'Info file').click();
  await wait(page);
  await shot(page, 'penuh-info');
  await page.mouse.click(120, 200); // di luar panel
  await wait(page, 300);
  await show(page);
  await button(page, 'Kembali').click();
  await page.setViewportSize({ width: 412, height: 896 });
  await wait(page, 700);
  assert.equal(await page.getByTestId('layar-penuh').count(), 0);
  assert.deepEqual([await video(page, 'playbackRate'), await video(page, 'muted')], [1, false]);
  await page.context().close();

  // Daftar putar dari feed: part 1 hanya punya "berikutnya".
  page = await open({ first: 'm006' });
  await wait(page, 600);
  await enter(page);
  assert.equal(await button(page, 'Sebelumnya').count(), 0);
  await shot(page, 'penuh-daftar-putar');
  await button(page, 'Berikutnya').click();
  await wait(page, 600);
  assert.equal(await video(page, 'paused'), false);
  await page.getByTestId('fs-kontrol').getByText('Part 2 / 12', { exact: true }).waitFor();
  assert.equal(await button(page, 'Sebelumnya').count(), 1);
  await show(page);
  await button(page, 'Daftar putar').click();
  await wait(page);
  await shot(page, 'penuh-daftar');
  await page.getByTestId('fs-daftar').getByText('Part 4 / 12', { exact: true }).click();
  await wait(page, 600);
  await page.getByTestId('fs-kontrol').getByText('Part 4 / 12', { exact: true }).waitFor();
  // Habis diputar: lanjut ke part 5 tanpa keluar dari layar penuh.
  await page.evaluate(() => {
    const v = [...document.querySelectorAll('video')].at(-1);
    v.currentTime = v.duration - 0.2;
  });
  await wait(page, 1500);
  await page.getByTestId('fs-kontrol').getByText('Part 5 / 12', { exact: true }).waitFor();
  // Keluar: daftar putar terbuka di part itu, lanjut dari posisi terakhir.
  await page.evaluate(() => {
    [...document.querySelectorAll('video')].at(-1).currentTime = 25;
  });
  await wait(page, 300);
  await show(page);
  await button(page, 'Kembali').click();
  await page.setViewportSize({ width: 412, height: 896 });
  await wait(page, 1500);
  assert.equal(await page.getByTestId('layar-penuh').count(), 0);
  await shot(page, 'penuh-keluar');
  const at = await video(page, 'currentTime');
  assert.ok(at >= 25 && at < 30, `posisi ${at}`);
  // Diketuk di layar: halaman part sebelum dan sesudahnya juga terpasang di luar layar.
  await page.mouse.click(200, 852);
  await wait(page);
  await shot(page, 'penuh-keluar-part');
  await page.getByRole('button', { name: 'Tutup', exact: true }).last().click();
  await wait(page);

  // Dari layar daftar putar: part terakhir hanya punya "sebelumnya".
  await enter(page);
  await show(page);
  await button(page, 'Daftar putar').click();
  await wait(page);
  await page.getByTestId('fs-daftar').evaluate((el) => (el.scrollTop = 9999));
  await wait(page);
  await page.getByTestId('fs-daftar').getByText('Part 12 / 12', { exact: true }).click();
  await wait(page, 600);
  await show(page);
  assert.equal(await button(page, 'Berikutnya').count(), 0);
  assert.equal(await button(page, 'Sebelumnya').count(), 1);
  await button(page, 'Kembali').click();
  await page.setViewportSize({ width: 412, height: 896 });
  await wait(page, 1500);
  await shot(page, 'penuh-keluar-daftar');
  await page.context().close();
};
