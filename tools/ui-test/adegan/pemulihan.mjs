// Internet terganggu di tengah video: lanjut sendiri. Juga yang disiapkan sebelum dibutuhkan.
import assert from 'node:assert/strict';

import { syncPage } from '../data.mjs';

const files = `({hasAllFilesAccess:()=>true,list:async()=>[],setPrivacy(){},setConnections(){},setRoom(){},
  networkChanged(){window.__ganti=(window.__ganti||0)+1},
  preload(a,b){if(a.length)(window.__siap=window.__siap||[]).push(a.map((x,i)=>[x.split('/').pop(),b[i]]))}})`;
const time = (page) =>
  page.evaluate(() => [...document.querySelectorAll('video')].at(-1)?.currentTime ?? -1);
const fail = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('video')].at(-1).dispatchEvent(new Event('error'))
  );
const seek = (page, t) =>
  page.evaluate((at) => {
    const v = [...document.querySelectorAll('video')].at(-1);
    v.muted = true; // Chrome menolak putar otomatis yang bersuara
    v.currentTime = at;
    return v.play();
  }, t);

export default async ({ open, shot }) => {
  let page = await open({ first: 'm001', files });
  await page.waitForFunction(() => window.__siap?.length);
  const list = (await page.evaluate(() => window.__siap)).at(-1);
  const deep = list.filter(([, bytes]) => bytes > 0);
  const index = list.filter(([, bytes]) => bytes === 0);
  // Dua video berikutnya dan pembuka sesi depan disiapkan isinya; sisanya indeks saja.
  assert.ok(deep.length >= 2 && deep.length <= 3, JSON.stringify(list));
  assert.ok(index.length >= 3 && index.some(([name]) => name.startsWith('m001')));
  assert.equal(new Set(list.map(([name]) => name)).size, list.length);
  const opener = await page.evaluate(() => localStorage.getItem('@reeloff_opener'));
  assert.ok(opener && opener !== 'm001');

  // Gagal di detik 20: pesan, lalu lanjut dari sana.
  await seek(page, 20);
  await page.waitForTimeout(600);
  await fail(page);
  await page.getByText('Menyambung lagi…').waitFor();
  await shot(page, 'pulih-menyambung');
  await page.waitForTimeout(3000);
  assert.equal(await page.getByText('Menyambung lagi…').count(), 0);
  let at = await time(page);
  assert.ok(at >= 20 && at < 27, `lanjut di ${at}`);

  // Tanpa internet: menunggu, lalu langsung lanjut begitu tersambung.
  await seek(page, 30);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__gantiJaringan('NONE'));
  await fail(page);
  await page.getByText('Menunggu internet…').waitFor();
  await shot(page, 'pulih-menunggu');
  await page.waitForTimeout(3000);
  await page.getByText('Menunggu internet…').waitFor();
  await page.evaluate(() => window.__gantiJaringan('WIFI'));
  await page.waitForTimeout(1500);
  assert.equal(await page.getByText('Menunggu internet…').count(), 0);
  at = await time(page);
  assert.ok(at >= 30 && at < 35, `lanjut di ${at}`);
  assert.equal(await page.evaluate(() => window.__ganti), 1);
  await page.context().close();

  // Pembuka dari sesi sebelumnya tampil pertama.
  const target = syncPage.items.find((i) => i.kind === 'video' && !i.series_id && i.id !== 'm001');
  page = await open({ files, storage: { '@reeloff_opener': target.id } });
  await page.waitForFunction(() => window.__siap?.length);
  const now = (await page.evaluate(() => window.__siap)).at(-1).map(([name]) => name);
  assert.ok(
    now.some((name) => name.startsWith(target.id)),
    `${target.id} bukan pembuka: ${now}`
  );
  assert.notEqual(await page.evaluate(() => localStorage.getItem('@reeloff_opener')), target.id);
  await page.context().close();
};
