// Pengaturan dan layar turunannya, terang dan gelap.
import assert from 'node:assert/strict';

import catatan from '../../../src/features/update/catatan.js';

const files = `({hasAllFilesAccess:()=>true,list:async()=>[],moveFile:async()=>"",dirSize:async()=>187000000,canInstall:()=>true,openInstallSettings(){},installApk:async()=>{},setPrivacy(){}})`;
const latest = {
  version: '9.0.0',
  versionCode: 90000,
  apk: 'https://github.com/cafeisekai/ReelOff/releases/download/v9.0.0/ReelOFF-v9.0.0.apk',
  size: 21_000_000,
  sha256: 'a'.repeat(64),
  notes: ['Tampilan baru', 'Tab Lokal'],
};

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const page = await open({ theme, files });
    const row = (name) => page.getByRole('button', { name, exact: true });
    const back = () => page.getByRole('button', { name: 'Kembali', exact: true }).last().click();
    const close = async () => {
      await page.getByRole('button', { name: 'Tutup', exact: true }).last().click();
      await page.waitForTimeout(300);
    };

    await page.getByRole('tab', { name: 'Pengaturan', exact: true }).click();
    await page.getByText('Akses semua file').waitFor();
    await shot(page, `pengaturan-atas-${theme}`);
    await row('Lisensi dan kredit').scrollIntoViewIfNeeded();
    await shot(page, `pengaturan-bawah-${theme}`);

    await row('Layar di recent apps').click();
    await page.getByText('Bila sesekali masih terlihat, pilih Kosong.').waitFor();
    await shot(page, `pengaturan-recent-${theme}`);
    await page.getByText('Kosong', { exact: true }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => localStorage.getItem('@reeloff_recents')), 'blank');

    await row('Penyimpanan dan cache').click();
    await page.getByText('Koleksi, riwayat, dan unduhan tidak ikut terhapus.').waitFor();
    await page.getByRole('radio', { name: '2 GB' }).click();
    await page.waitForTimeout(900);
    await shot(page, `pengaturan-cache-${theme}`);
    await back();

    await row('Yang baru').click();
    await page.getByText(catatan.items[0][0]).waitFor();
    await shot(page, `pengaturan-yangbaru-${theme}`);
    await back();

    await row('Lisensi dan kredit').click();
    await page.getByText('OffReel', { exact: true }).waitFor();
    await shot(page, `pengaturan-lisensi-${theme}`);
    await back();

    await row('Ekspor').click();
    await shot(page, `pengaturan-ekspor-${theme}`);
    await close();

    await page.route('https://github.com/**', (r) =>
      r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: latest })
    );
    await row('Versi').click();
    await page.getByText('ReelOFF 9.0.0').waitFor();
    await shot(page, `pengaturan-pembaruan-${theme}`);
    await page.getByText('Nanti', { exact: true }).click();
    await page.waitForTimeout(300);
    const later = await page.evaluate(() => localStorage.getItem('@reeloff_update_later'));
    assert.equal(JSON.parse(later).versionCode, 90000);
    await page.context().close();
  }

  // Kabar dan pesan singkat memakai gaya ReelOFF, bukan bawaan Android.
  const pesan = await open({ files });
  await pesan.route('https://github.com/**', (r) => r.abort());
  await pesan.getByRole('tab', { name: 'Pengaturan', exact: true }).click();
  await pesan.getByRole('button', { name: 'Versi', exact: true }).click();
  await pesan.getByText('Tidak bisa mengecek').nth(1).waitFor();
  await pesan.waitForTimeout(300);
  await shot(pesan, 'pengaturan-pesan');
  await pesan.context().close();

  // Mode turbo dan hemat data saling mematikan, dan setelannya sampai ke mesin video.
  const turbo = await open({
    files: files.replace(
      'setPrivacy(){}',
      'setPrivacy(){},setConnections:(n)=>{window.__sambungan=n}'
    ),
    first: 'm001',
    storage: { '@reeloff_data_saver': '1' },
  });
  await turbo.getByRole('tab', { name: 'Pengaturan', exact: true }).click();
  const sakelar = (name) => turbo.getByRole('switch', { name, exact: true });
  await sakelar('Mode turbo').click();
  await turbo.waitForTimeout(400);
  await shot(turbo, 'pengaturan-turbo');
  const simpan = (k) => turbo.evaluate((n) => localStorage.getItem(n), k);
  assert.deepEqual(
    [await simpan('@reeloff_turbo'), await simpan('@reeloff_data_saver')],
    ['1', '0']
  );
  await sakelar('Hemat data seluler').click();
  await turbo.waitForTimeout(200);
  assert.deepEqual(
    [await simpan('@reeloff_turbo'), await simpan('@reeloff_data_saver')],
    ['0', '1']
  );
  await turbo.context().close();
  const cepat = await open({
    files: files.replace(
      'setPrivacy(){}',
      'setPrivacy(){},setRoom(){},setConnections:(n)=>{window.__sambungan=n},preload:(a)=>{if(a.length)window.__siap=a.length}'
    ),
    first: 'm001',
    storage: { '@reeloff_turbo': '1' },
  });
  await cepat.waitForFunction(() => window.__sambungan === 24);
  await cepat.waitForFunction(() => window.__siap > 0);
  await cepat.context().close();

  // Data seluler + hemat data: bertanya dulu sebelum mengunduh pembaruan.
  const hemat = await open({
    files,
    network: 'CELLULAR',
    storage: { '@reeloff_data_saver': '1' },
  });
  await hemat.route('https://github.com/**', (r) =>
    r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: latest })
  );
  await hemat.getByRole('tab', { name: 'Pengaturan', exact: true }).click();
  await hemat.getByRole('button', { name: 'Versi', exact: true }).click();
  await hemat.getByText('Perbarui', { exact: true }).click();
  await hemat.getByText('Kamu memakai data seluler.', { exact: false }).waitFor();
  await shot(hemat, 'pengaturan-pembaruan-seluler');
  await hemat.context().close();

  // Dicegah Play Protect dua kali: file tetap ada, "Pasang lagi" tidak mengunduh ulang.
  const gagal = await open({
    files: files.replace(
      'installApk:async()=>{}',
      `checkApk:async()=>{},tidyInstalls:async()=>{},openApk:async()=>{window.__sistem=1},installApk:async()=>{await new Promise((r)=>setTimeout(r,1200));throw Object.assign(new Error('x'),{code:'BLOCKED'})}`
    ),
  });
  await gagal.evaluate((n) => (window.__ukuranApk = n), latest.size);
  await gagal.route('https://github.com/**', (r) =>
    r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: latest })
  );
  await gagal.getByRole('tab', { name: 'Pengaturan', exact: true }).click();
  await gagal.getByRole('button', { name: 'Versi', exact: true }).click();
  await gagal.getByText('Perbarui', { exact: true }).click();
  await gagal.getByText('Memasang…', { exact: false }).waitFor();
  await shot(gagal, 'pengaturan-pembaruan-memasang');
  await gagal.getByText('Berkasnya masih tersimpan', { exact: false }).waitFor();
  await gagal.getByText('Pasang lagi', { exact: true }).click();
  await gagal.getByText('Pasang lewat pemasang sistem').waitFor();
  await shot(gagal, 'pengaturan-pembaruan-gagal');
  await gagal.getByText('Pasang lewat pemasang sistem').click();
  await gagal.waitForFunction(() => window.__sistem === 1);
  assert.equal(await gagal.evaluate(() => window.__unduh), 1);
  await gagal.context().close();

  // Versi baru pertama kali terbuka: "Yang baru" tampil sekali.
  const naik = await open({ files, storage: { '@reeloff_seen_version': '29000' } });
  await naik.getByText(catatan.items[0][0]).waitFor();
  await naik.context().close();
};
