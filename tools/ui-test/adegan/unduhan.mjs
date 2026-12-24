// Layar Unduhan: kosong dan berisi keempat kelompok, terang dan gelap.
import assert from 'node:assert/strict';

const files = `({hasAllFilesAccess:()=>true,list:async()=>[],moveFile:async()=>"",dirSize:async()=>187000000,canInstall:()=>true,openInstallSettings(){},installApk:async()=>{},setPrivacy(){}})`;
const root = '/storage/emulated/0/Download/ReelOFF';
const MB = 1024 * 1024;
const job = (id, title, status, extra = {}, file = {}) => ({
  id,
  title,
  createdAt: 1,
  finishedAt: 1,
  status,
  files: [
    {
      key: `${id}:0`,
      uri: 'https://archive.org/download/tahan/file.mp4',
      id: extra.media || 'm001',
      filename: `${title}.mp4`,
      kind: 'video',
      size: 40 * MB,
      total: 40 * MB,
      bytes: status === 'done' ? 40 * MB : 12 * MB,
      status,
      ...file,
    },
  ],
  ...extra,
});
const jobs = [
  job('a', 'Video Berjalan', 'waiting', { media: 'm002' }),
  job('b', 'Video Menunggu Wi-Fi', 'waiting', { media: 'm003' }, { bytes: 0 }),
  job('c', 'Video Dijeda dengan nama yang cukup panjang sekali', 'paused', { media: 'm004' }),
  job(
    'd',
    'Video Selesai',
    'done',
    { media: 'm001' },
    { target: { mode: 'folder', final: `${root}/Video/Video Selesai.mp4` } }
  ),
  job('e', 'Video Gagal', 'error', { media: 'm005', error: 'Gagal mengunduh (HTTP 503)' }),
  job('f', 'Video Dibatalkan', 'cancelled', { media: 'm006' }),
];

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const empty = await open({ theme, files });
    await empty.getByRole('tab', { name: 'Unduhan', exact: true }).click();
    await empty.getByText('Belum ada unduhan').waitFor();
    await shot(empty, `unduhan-kosong-${theme}`);
    await empty.context().close();

    const page = await open({
      theme,
      files: files.replace('list:async()=>[]', 'list:async()=>["Video Selesai.mp4"]'),
      network: 'CELLULAR',
      storage: {
        '@reeloff_data_saver': '1',
        '@reeloff_downloads_v1': JSON.stringify(jobs),
      },
    });
    // Alamat yang tidak pernah dijawab: unduhan tetap berstatus "Mengunduh".
    await page.route('https://archive.org/download/tahan/**', () => {});
    await page.getByRole('tab', { name: 'Unduhan', exact: true }).click();
    await page.getByText('Menunggu Wi-Fi').first().waitFor();
    await page.getByRole('button', { name: 'Unduh sekarang' }).first().click();
    await page.getByText('Berjalan', { exact: true }).waitFor();
    await page.waitForTimeout(800);
    await shot(page, `unduhan-isi-${theme}`);

    // Ketuk yang selesai: tab Lokal, lalu pemutar.
    await page.getByRole('button', { name: 'Video Selesai', exact: true }).click();
    await page.waitForTimeout(800);
    await shot(page, `unduhan-putar-${theme}`);
    await page.context().close();
  }

  // Di Wi-Fi, yang menunggu lanjut sendiri saat aplikasi dibuka.
  const wifi = await open({
    files,
    storage: {
      '@reeloff_data_saver': '1',
      '@reeloff_downloads_v1': JSON.stringify([job('g', 'Video Lanjut', 'waiting')]),
    },
  });
  await wifi.route('https://archive.org/download/tahan/**', () => {});
  await wifi.getByRole('tab', { name: 'Unduhan', exact: true }).click();
  await wifi.getByText('Mengunduh', { exact: true }).waitFor();
  assert.equal(await wifi.getByText('Menunggu Wi-Fi').count(), 0);
  await wifi.context().close();
};
