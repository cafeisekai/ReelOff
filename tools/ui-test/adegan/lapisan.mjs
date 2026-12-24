// Bilah atas Beranda tidak boleh menembus layar di atasnya (tab lain dan layar tumpukan).
import assert from 'node:assert/strict';

const FIND = `window.__nav = () => {
  const root = document.getElementById('root');
  const key = Object.keys(root).find((k) => k.startsWith('__reactContainer'));
  const todo = [root[key].stateNode.current];
  while (todo.length) {
    const f = todo.pop();
    if (f.memoizedProps?.value?.setHomeTab) return f.memoizedProps.value;
    if (f.sibling) todo.push(f.sibling);
    if (f.child) todo.push(f.child);
  }
};`;

export default async ({ open, shot }) => {
  const page = await open({ first: 'm001', init: FIND });
  // Elemen teratas di letak ketiga tab atas dan ikon cari milik Beranda.
  const pierced = () =>
    page.evaluate(() => {
      const own = [...document.querySelectorAll('[role=tab],[aria-label=Cari]')].filter(
        (e) =>
          e.getBoundingClientRect().top < 60 &&
          /Lokal|Disukai|Feed|Cari/.test(e.innerText + e.ariaLabel)
      );
      return own.filter((e) => {
        const b = e.getBoundingClientRect();
        const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return e.contains(top);
      }).length;
    });
  assert.ok((await pierced()) >= 3, 'bilah atas harus ada di Beranda');
  const bad = [];
  const check = async (name) => {
    await page.waitForTimeout(500);
    const n = await pierced();
    await shot(page, `lapisan-${name}`);
    if (n) bad.push(`${name} (${n})`);
  };
  for (const tab of ['collections', 'downloads', 'settings']) {
    await page.evaluate((t) => window.__nav().setTab(t), tab);
    await check(tab);
  }
  await page.evaluate(() => window.__nav().setHomeTab('feed'));
  for (const [name, params] of [
    ['notes', {}],
    ['creator', { id: 5 }],
    ['search', {}],
    ['history', {}],
    ['localFolders', {}],
    ['collection', { id: 'liked' }],
  ]) {
    await page.evaluate(([n, p]) => window.__nav().open(n, p), [name, params]);
    await check(name);
    await page.evaluate(() => window.__nav().back());
    await page.waitForTimeout(200);
  }
  assert.deepEqual(bad, [], 'bilah atas menembus');
};
