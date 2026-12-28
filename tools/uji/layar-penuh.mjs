// Layar penuh: seek 10 detik per cm, pilihan kecepatan, dan tetangga di daftar putar.
import assert from 'node:assert/strict';

import {
  SPEEDS,
  cmWidth,
  holdMove,
  holdStart,
  neighbours,
  speedLabel,
  swipeTarget,
} from '../../src/features/feed/fullscreenMath.js';
import { handOver, takeOver } from '../../src/features/feed/handover.js';

// 3 cm ke kanan = maju 30 detik, 2 cm ke kiri = mundur 20 detik, tidak keluar dari video.
assert.equal(swipeTarget(100, 3 * 60, 60, 600), 130);
assert.equal(swipeTarget(100, -2 * 60, 60, 600), 80);
assert.equal(swipeTarget(5, -600, 60, 600), 0);
assert.equal(swipeTarget(595, 600, 60, 600), 599.9);
assert.equal(cmWidth(55.2), 55.2);
for (const odd of [undefined, 0, NaN, 12, 400]) assert.equal(cmWidth(odd), 63);

// Kanan mempercepat, kiri memperlambat; digeser per langkah dan berhenti di ujung.
assert.equal(SPEEDS[holdStart(700, 900, 2)], 2);
assert.equal(SPEEDS[holdStart(700, 900, 1.5)], 1.5);
assert.equal(SPEEDS[holdStart(200, 900, 2)], 0.5);
const two = SPEEDS.indexOf(2);
assert.equal(SPEEDS[holdMove(two, 10)], 2);
assert.equal(SPEEDS[holdMove(two, 36)], 2.5);
assert.equal(SPEEDS[holdMove(two, -72)], 1);
assert.equal(SPEEDS[holdMove(two, 9999)], 4);
assert.equal(SPEEDS[holdMove(two, -9999)], 0.25);
assert.equal(speedLabel(0.25), '0,25x');

// Tombol sebelumnya dan berikutnya hanya ada bila videonya ada.
const parts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.deepEqual(neighbours(parts, 'a'), { index: 0, prev: undefined, next: parts[1] });
assert.deepEqual(neighbours(parts, 'b'), { index: 1, prev: parts[0], next: parts[2] });
assert.deepEqual(neighbours(parts, 'c'), { index: 2, prev: parts[1], next: undefined });
assert.deepEqual(neighbours([], 'a'), { index: -1, prev: undefined, next: undefined });

// Titipan posisi hanya untuk video yang dituju, dan sekali pakai.
handOver('b', 42);
assert.equal(takeOver('a'), 0);
assert.equal(takeOver('b'), 42);
assert.equal(takeOver('b'), 0);
