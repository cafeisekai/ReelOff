// Disukai, Koleksi, isi koleksi, halaman kreator, riwayat, dan lembar simpan.
// Layar yang pintunya dibuat paket lain dibuka lewat konteks navigasi (dicari di pohon React),
// jadi adegan ini tidak butuh perubahan kode aplikasi.
import assert from 'node:assert/strict';

const KEY = '@reeloff_collections_v1';
const thumb = (id) => `https://archive.org/download/tiruan/${id}_p.webp`;
const record = (key, extra = {}) => ({
  key,
  source: key.startsWith('local-') ? 'local' : 'cloud',
  kind: 'video',
  filename: `Media ${key}.mp4`,
  channelName: 'Contoh',
  thumb: thumb(key),
  width: 1920,
  height: 1080,
  savedAt: Date.now(),
  ...extra,
});
const saved = (liked, custom = []) => {
  const keys = [...liked, ...custom.flatMap((c) => c.keys)];
  return JSON.stringify({
    v: 1,
    collections: [{ id: 'liked', name: 'Disukai', builtin: true, keys: liked }, ...custom],
    records: Object.fromEntries(keys.map((k) => [k, record(k)])),
  });
};
const FULL = saved(
  ['m001', 'm002', 'm003', 'm006', 'm018', 'm019', 'm999'],
  [
    { id: 'c-a', name: 'Favorit malam', keys: ['m002', 'm004', 'm020', 'm021'] },
    { id: 'c-b', name: 'Tonton nanti', keys: ['m003', 'm999'] },
    { id: 'c-c', name: 'Koleksi kosong', keys: [] },
  ]
);
const HOUR = 3_600_000;
const history = JSON.stringify(
  [
    ['m001', 0],
    ['m002', HOUR / 60],
    ['m003', 24 * HOUR],
    ['m006', 25 * HOUR],
    ['m019', 96 * HOUR],
  ].map(([k, ago]) => record(k, { savedAt: Date.now() - ago }))
);

// Menjalankan `fn(fiber)` pada pohon React sampai mengembalikan nilai.
const FIND = `window.__cari = (fn) => {
  const root = document.getElementById('root');
  const key = Object.keys(root).find((k) => k.startsWith('__reactContainer'));
  const todo = [root[key].stateNode.current];
  while (todo.length) {
    const f = todo.pop();
    const out = fn(f);
    if (out) return out;
    if (f.sibling) todo.push(f.sibling);
    if (f.child) todo.push(f.child);
  }
};`;
const nav = (page, method, ...args) =>
  page.evaluate(
    ([method, args]) => {
      const value = window.__cari(
        (f) => f.memoizedProps?.value?.setHomeTab && f.memoizedProps.value
      );
      value[method](...args);
    },
    [method, args]
  );
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const keysOf = async (page, id) => (await stored(page)).collections.find((c) => c.id === id).keys;
const hold = async (page, target) => {
  const box = await target.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
};
const button = (page, name) => page.getByRole('button', { name, exact: true }).last();
const cells = (page) => page.getByTestId('media-cell').filter({ visible: true });
const pause = (page, ms = 500) => page.waitForTimeout(ms);

export default async ({ open, shot }) => {
  for (const theme of ['light', 'dark']) {
    const t = theme === 'light' ? 'terang' : 'gelap';
    const start = (storage) => open({ theme, first: 'm001', storage, init: FIND });

    let page = await start({ [KEY]: FULL, '@reeloff_history_v1': history });
    await nav(page, 'setHomeTab', 'liked');
    await pause(page, 900);
    await shot(page, `pustaka-disukai-${t}`);
    await hold(page, cells(page).nth(0));
    await cells(page).nth(1).click();
    await shot(page, `pustaka-disukai-pilih-${t}`);
    await button(page, 'Batal suka').click();
    await pause(page);
    assert.deepEqual(await keysOf(page, 'liked'), ['m003', 'm006', 'm018', 'm019', 'm999']);
    await button(page, 'Bersihkan').click();
    await pause(page);
    await shot(page, `pustaka-bersihkan-${t}`);
    await button(page, 'Bersihkan').click();
    await pause(page);
    assert.deepEqual(await keysOf(page, 'liked'), ['m003', 'm006', 'm018', 'm019']);
    await button(page, 'Tampilkan sebagai daftar').click();
    await pause(page);
    await shot(page, `pustaka-disukai-daftar-${t}`);

    await page.getByRole('tab', { name: 'Koleksi', exact: true }).click();
    await pause(page, 900);
    await shot(page, `pustaka-koleksi-${t}`);
    await hold(page, button(page, 'Tonton nanti'));
    await pause(page);
    await shot(page, `pustaka-koleksi-menu-${t}`);
    await page.getByText('Naikkan urutan').click();
    await pause(page);
    assert.equal((await stored(page)).collections[1].id, 'c-b');
    await page.getByText('Ganti nama', { exact: true }).click();
    await page.getByPlaceholder('Nama koleksi').fill('Nanti saja');
    await button(page, 'Simpan').click();
    await pause(page);
    assert.equal((await stored(page)).collections[1].name, 'Nanti saja');
    await hold(page, button(page, 'Koleksi kosong'));
    await pause(page);
    await page.getByText('Hapus koleksi', { exact: true }).click();
    await pause(page);
    await button(page, 'Hapus').click();
    await pause(page);
    assert.equal((await stored(page)).collections.length, 3);
    await button(page, 'Buat koleksi').click();
    await pause(page);
    await page.getByPlaceholder('Nama koleksi').fill('Baru');
    await shot(page, `pustaka-koleksi-buat-${t}`);
    await button(page, 'Buat').click();
    await pause(page);
    assert.equal((await stored(page)).collections.at(-1).name, 'Baru');

    await button(page, 'Favorit malam').click();
    await pause(page, 900);
    await shot(page, `pustaka-isi-koleksi-${t}`);
    await hold(page, page.getByRole('button', { name: 'Video Tegak', exact: true }).last());
    await shot(page, `pustaka-isi-koleksi-pilih-${t}`);
    await button(page, 'Keluarkan').click();
    await pause(page);
    assert.deepEqual(await keysOf(page, 'c-a'), ['m004', 'm020', 'm021']);

    await nav(page, 'open', 'creator', { id: 5 });
    await pause(page, 1200);
    await shot(page, `pustaka-kreator-${t}`);
    await nav(page, 'back');
    await nav(page, 'open', 'creator', { id: null });
    await pause(page, 900);
    await shot(page, `pustaka-tanpa-kreator-${t}`);
    await nav(page, 'back');

    await nav(page, 'open', 'history');
    await pause(page, 900);
    await shot(page, `pustaka-riwayat-${t}`);
    await button(page, 'Hapus dari riwayat').click();
    await button(page, 'Hapus semua riwayat').click();
    await pause(page);
    await button(page, 'Hapus semua').click();
    await pause(page);
    await shot(page, `pustaka-riwayat-kosong-${t}`);
    assert.equal(await page.evaluate(() => localStorage.getItem('@reeloff_history_v1')), '[]');
    await page.context().close();

    page = await start({});
    await nav(page, 'setHomeTab', 'liked');
    await pause(page);
    await shot(page, `pustaka-disukai-kosong-${t}`);
    await page.getByRole('tab', { name: 'Koleksi', exact: true }).click();
    await pause(page);
    await shot(page, `pustaka-koleksi-kosong-${t}`);

    // Lembar simpan dibuka dari tombol simpan di feed.
    await nav(page, 'setHomeTab', 'feed');
    await pause(page, 900);
    await page.evaluate(() => {
      const icon = window.__cari((f) => /^bookmark/.test(f.memoizedProps?.name) && f.child && f);
      let f = icon;
      while (!(f.stateNode instanceof Element)) f = f.child;
      f.stateNode.click();
    });
    await pause(page);
    await page.getByText('Koleksi baru').click();
    await page.getByPlaceholder('Nama koleksi').fill('Simpanan');
    await button(page, 'Buat').click();
    await pause(page);
    assert.equal((await stored(page)).collections.at(-1).keys[0], 'm001');
    await shot(page, `pustaka-simpan-${t}`);
    await page.context().close();
  }
};
