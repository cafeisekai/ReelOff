// Kerangka: semua tab terbuka tanpa galat, satu request sinkron.
import assert from 'node:assert/strict';

export default async ({ open, shot }) => {
  const page = await open({ first: 'm001' });
  await shot(page, 'dasar-feed');
  for (const tab of ['Koleksi', 'Unduhan', 'Pengaturan', 'Beranda']) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await page.waitForTimeout(150);
  }
  assert.equal(page.syncCount, 1);
};
