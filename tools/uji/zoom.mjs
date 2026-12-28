// Zoom otomatis menurut resolusi file, dan pilihan versi gambar.
import assert from 'node:assert/strict';

import {
  fitWithin,
  fitsWhole,
  hasBetterOriginal,
  previewFor,
} from '../../src/features/feed/imageTiers.js';
import {
  QUICK_ZOOM,
  alignToPixel,
  fitScale,
  focusOn,
  snapToPixel,
  zoomLimit,
} from '../../src/features/feed/zoomMath.js';

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} bukan ${b}`);
const D = 3;
const W = 1220 / D;
const H = 2712 / D;
const limitFor = (w, h, cover) => zoomLimit(fitScale(w, h, W, H, D, cover), true);

// Batas zoom versi asli 150% dari 1:1.
near(limitFor(4320, 7680), (4320 * 1.5) / 1220);
near(limitFor(7680, 4320), (7680 * 1.5) / 1220);
near(limitFor(15360, 8640), (15360 * 1.5) / 1220);
near(limitFor(16384, 16384), (16384 * 1.5) / 1220);
near(limitFor(30000, 4000), (30000 * 1.5) / 1220); // panorama: tidak dibatasi 16x
near(limitFor(7680, 4320, true), Math.max(3, (4320 * 1.5) / 2712));
assert.equal(limitFor(1000, 1500), 3, 'gambar kecil tetap bisa diperbesar');
// Video dan pratinjau: seperti sebelumnya.
assert.equal(zoomLimit(0, true), 4);
assert.equal(zoomLimit(fitScale(1600, 900, W, H, D), false), 4);
assert.equal(zoomLimit(1 / 40, false), 16);
assert.equal(fitScale(undefined, 10, W, H, D), 0);

// Ketuk dua kali: titik yang diketuk tetap di tempatnya.
assert.equal(QUICK_ZOOM, 1.75);
for (const at of [0, 100, 206, 412]) {
  const t = focusOn(at, 412, QUICK_ZOOM);
  near((at - 206) * QUICK_ZOOM + 206 + t, at);
}

// Mendekati 1:1 dibulatkan, selain itu dibiarkan.
assert.equal(snapToPixel(9.8, 0.1), 1 / 0.1);
assert.equal(snapToPixel(9, 0.1), 9);
assert.equal(snapToPixel(1.01, 1), 1.01, 'gambar seukuran layar tidak dikunci');

// Tepi gambar jatuh di piksel layar.
for (const t of [0, 1.234, -57.71]) {
  const size = 7681 / D;
  const moved = alignToPixel(t, 203.4, size, D);
  const edge = (203.4 + moved - size / 2) * D;
  near(edge, Math.round(edge), 1e-6);
  assert.ok(Math.abs(moved - t) <= 0.5 / D + 1e-9);
}

// HD ditawarkan bila file aslinya memang lebih besar.
const cloud = {
  uri: 'https://x/p.webp',
  originalUri: 'https://x/a.png',
  width: 7680,
  height: 4320,
};
assert.equal(hasBetterOriginal(cloud), true);
assert.deepEqual(previewFor(cloud), { uri: cloud.uri, w: 1600, h: 900 });
assert.equal(hasBetterOriginal({ uri: 'https://x/p.webp', width: 9000, height: 9000 }), false);
assert.equal(hasBetterOriginal({ uri: 'content://media/1', width: 8000, height: 6000 }), true);
assert.equal(hasBetterOriginal({ uri: 'file:///a.jpg', width: 1080, height: 1920 }), false);
assert.equal(hasBetterOriginal({ uri: 'content://media/1' }), false);
assert.equal(fitsWhole(4000, 4000), true);
assert.equal(fitsWhole(7680, 4320), false);
assert.equal(fitWithin(0, 10, 100), null);
