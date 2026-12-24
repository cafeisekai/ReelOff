// Album (carousel 2.0): titik untuk album pendek, scrubber untuk 9 gambar atau lebih. Server
// tidak pernah mengirim album, jadi itemnya dibuat di sini dan dibuka lewat konteks navigasi.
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
const album = (n) => {
  const images = Array.from({ length: n }, (_, i) => {
    const id = `m${String(i + 1).padStart(3, '0')}`;
    const uri = `https://archive.org/download/tiruan/${id}_p.webp`;
    return {
      id: `g${i}`,
      uri,
      posterUri: uri,
      thumbUri: uri,
      filename: `Album ${i + 1}.jpg`,
      width: 1080,
      height: 1920,
    };
  });
  return {
    ...images[0],
    id: `album-${n}`,
    source: 'cloud',
    kind: 'image',
    type: 'image',
    dim: '2D',
    labels: [{ id: 1, type: 'country', name: 'Jepang' }],
    creators: [],
    images,
  };
};

export default async ({ open, shot }) => {
  const page = await open({ first: 'm001', init: FIND });
  for (const n of [4, 12]) {
    const item = album(n);
    await page.evaluate(
      (it) => window.__nav().open('player', { items: [it], startId: it.id, title: 'Album' }),
      item
    );
    await page.waitForTimeout(900);
    assert.ok(await page.getByText('Album 1', { exact: true }).isVisible());
    await shot(page, `album-${n}`);
    await page.evaluate(() => window.__nav().back());
    await page.waitForTimeout(300);
  }
};
