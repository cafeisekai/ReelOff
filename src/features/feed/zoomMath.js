// Hitungan zoom. Fungsi murni, diuji dengan Node (tools/uji/zoom.mjs).

const MIN_LIMIT = 4;
const MAX_LIMIT = 16;
const MIN_PIXEL_LIMIT = 3; // gambar kecil: 1:1 hampir sama dengan ukuran layar, tetap bisa diperbesar

/**
 * Banyak piksel layar untuk satu piksel gambar saat gambar pas di kotaknya. Zoom sebesar 1/fit
 * berarti 1:1. `cover` = gambar memenuhi kotak, bukan masuk seluruhnya.
 */
export function fitScale(naturalW, naturalH, boxW, boxH, density, cover) {
  if (!naturalW || !naturalH || !boxW || !boxH || !density) return 0;
  const x = (boxW * density) / naturalW;
  const y = (boxH * density) / naturalH;
  return cover ? Math.max(x, y) : Math.min(x, y);
}

/**
 * How far a picture may be zoomed in. For the original file (`exact`) that is exactly 1:1:
 * every pixel of the file on one pixel of the screen, about 3.5x for an 8K portrait and 13x
 * for a 16K landscape on a phone. Otherwise (video, light preview) twice that, within 4x-16x.
 */
export function zoomLimit(fit, exact) {
  if (!(fit > 0)) return MIN_LIMIT;
  if (exact) return Math.max(MIN_PIXEL_LIMIT, 1 / fit);
  return Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, 2 / fit));
}

/** Zoom yang hampir 1:1 dibulatkan ke 1:1 tepat. */
export function snapToPixel(s, fit) {
  const one = 1 / fit;
  return fit > 0 && one > 1.05 && Math.abs(s - one) < one * 0.04 ? one : s;
}

/**
 * Geseran `t` (dp) yang membuat tepi gambar jatuh tepat di batas piksel layar, supaya 1:1 tidak
 * kabur. `center` = tengah kotak di layar (dp), `size` = ukuran gambar di layar (dp).
 */
export function alignToPixel(t, center, size, density) {
  const edge = (center + t - size / 2) * density;
  return t + (Math.round(edge) - edge) / density;
}

/** "7680 × 4320". */
export const sizeText = (w, h) => `${w} × ${h}`;
