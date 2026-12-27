// Alur pembaruan: APK bertahan sampai versi baru terpasang, sisanya dibersihkan.
import assert from 'node:assert/strict';

import { KEEP_MS, createFlow } from '../../src/features/update/alur.js';

const info = {
  version: '4.0.0',
  versionCode: 40000,
  apk: 'https://github.com/x.apk',
  size: 1000,
  sha256: 'a'.repeat(64),
  notes: [],
};
const APK = 'ReelOFF-40000.apk';
const PART = `${APK}.bagian`;
const err = (code) => Object.assign(new Error(code), { code });

/** HP tiruan: file, simpanan, dan pemasang bertahan walau alurnya dibuat ulang. */
function phone() {
  const p = {
    files: {},
    saved: null,
    code: 30400,
    time: 1e12,
    downloads: [],
    installs: 0,
    tidied: 0,
    system: 0,
    allowed: true,
  };
  p.net = async ({ name, offset }) => {
    p.files[name] = info.size;
    return offset ? 206 : 200;
  };
  p.result = async () => {
    throw err('CANCELLED');
  };
  p.check = async () => {};
  p.open = async () => {
    const flow = createFlow({
      currentCode: p.code,
      now: () => p.time,
      store: {
        load: async () => p.saved && JSON.parse(p.saved),
        save: async (o) => void (p.saved = JSON.stringify(o)),
      },
      disk: {
        size: async (n) => p.files[n] || 0,
        remove: async (n) => void delete p.files[n],
        clear: async () => void (p.files = {}),
        rename: async (a, b) => {
          p.files[b] = p.files[a];
          delete p.files[a];
        },
        download: async (o) => {
          p.downloads.push(o.offset);
          return p.net(o);
        },
      },
      installer: {
        allowed: () => p.allowed,
        check: (n) => p.check(n),
        install: async (n) => {
          p.installs += 1;
          assert.equal(p.files[n], info.size, 'APK harus ada saat dipasang');
          return p.result();
        },
        openSystem: async () => void (p.system += 1),
        tidy: async () => void (p.tidied += 1),
      },
    });
    await flow.start();
    return flow;
  };
  return p;
}

// Dicegah Play Protect: APK tetap ada, "Pasang lagi" tidak mengunduh.
{
  const p = phone();
  let f = await p.open();
  assert.equal(f.state.step, 'none');
  await f.offer(info);
  await f.download();
  assert.equal(f.state.step, 'failed');
  assert.equal(f.state.error, 'CANCELLED');
  assert.deepEqual(p.files, { [APK]: 1000 });
  await f.install();
  assert.equal(f.state.failures, 2);
  await f.openSystem();
  assert.equal(p.system, 1);

  // Aplikasi ditutup dan dibuka lagi: masih bisa langsung dipasang.
  f = await p.open();
  assert.equal(f.state.step, 'failed');
  await f.offer({ ...info, notes: ['x'] }); // server menawarkan versi yang sama
  assert.equal(f.state.step, 'failed');
  await f.install();
  assert.deepEqual([p.downloads.length, p.installs], [1, 3]);

  // Versi barunya terpasang: semua sisa dibuang.
  p.code = 40000;
  f = await p.open();
  assert.equal(f.state.step, 'none');
  assert.deepEqual(p.files, {});
  assert.equal(p.tidied, 3);
}

// Proses mati saat pemasangan: kembali siap dipasang.
{
  const p = phone();
  let f = await p.open();
  p.result = () => new Promise(() => {});
  await f.offer(info);
  f.download();
  while (f.state.step !== 'install') await new Promise((r) => setTimeout(r));
  // "Pasang lagi" selama menunggu; jawaban percobaan lama diabaikan.
  let lama;
  p.result = () => new Promise((_, no) => (lama = no));
  f.install();
  while (!lama) await new Promise((r) => setTimeout(r));
  p.result = () => new Promise(() => {});
  f.install();
  while (p.installs < 3) await new Promise((r) => setTimeout(r));
  lama(err('REPLACED'));
  await new Promise((r) => setTimeout(r));
  assert.equal(f.state.step, 'install');
  f = await p.open();
  assert.equal(f.state.step, 'ready');
  assert.deepEqual(p.files, { [APK]: 1000 });

  // Tidak jadi dipasang seminggu: ruangnya dikembalikan.
  p.time += KEEP_MS + 1;
  f = await p.open();
  assert.equal(f.state.step, 'offer');
  assert.deepEqual(p.files, {});
}

// Unduhan putus lalu dilanjutkan, dan jeda.
{
  const p = phone();
  const ok = p.net;
  let f = await p.open();
  await f.offer(info);
  p.net = async ({ name }) => {
    p.files[name] = 400;
    throw new Error('putus');
  };
  await f.download();
  assert.deepEqual([f.state.step, f.state.error, f.state.received], ['offer', 'DOWNLOAD', 400]);
  f = await p.open();
  assert.equal(f.state.received, 400);
  p.net = ({ onTask, name }) =>
    new Promise((yes) => {
      p.files[name] = 600;
      onTask({ cancel: () => yes(undefined) });
      f.pause();
    });
  await f.download();
  assert.deepEqual([f.state.step, f.state.error, f.state.received], ['offer', null, 600]);
  p.net = ok;
  await f.download();
  assert.deepEqual(p.downloads, [0, 400, 600]);
  assert.equal(f.state.step, 'failed');
  assert.deepEqual(p.files, { [APK]: 1000 });
}

// Server mengabaikan permintaan lanjutan: potongan dibuang, bukan disambung.
{
  const p = phone();
  const f = await p.open();
  await f.offer(info);
  p.files[PART] = 400;
  p.net = async ({ name }) => {
    p.files[name] = 1400;
    return 200;
  };
  await f.download();
  assert.equal(f.state.error, 'DOWNLOAD');
  assert.deepEqual(p.files, {});
}

// File rusak atau palsu: dibuang, tidak pernah sampai ke pemasang.
{
  const p = phone();
  const f = await p.open();
  await f.offer(info);
  p.check = async () => {
    throw err('SHA256');
  };
  await f.download();
  assert.deepEqual([f.state.step, f.state.error, p.installs], ['offer', 'SHA256', 0]);
  assert.deepEqual(p.files, {});
}

// Izin belum ada: APK menunggu, lalu lanjut sendiri. File hilang: tawarkan unduh lagi.
{
  const p = phone();
  p.allowed = false;
  const f = await p.open();
  await f.offer(info);
  await f.download();
  assert.equal(f.state.needsPermission, true);
  await f.resume();
  assert.equal(p.installs, 0);
  p.allowed = true;
  await f.resume();
  assert.equal(p.installs, 1);
  p.files = {};
  await f.install();
  assert.deepEqual([f.state.step, f.state.error], ['offer', 'MISSING']);
}

// Versi yang lebih baru lagi: APK sebelumnya dibuang, jadi paling banyak satu tersimpan.
{
  const p = phone();
  const f = await p.open();
  await f.offer(info);
  await f.download();
  await f.offer({ ...info, versionCode: 40100, sha256: 'b'.repeat(64) });
  assert.equal(f.state.step, 'offer');
  assert.deepEqual(p.files, {});
}
