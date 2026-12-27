// Two quality levels for pictures.
//
// "Preview" is what the feed shows: the 1600 px copy made by the VPS, or a picture on the phone
// scaled down to the screen.
// "Original" is the file itself, at its real resolution, up to 16K and beyond. It is loaded by
// the HD button, or by zooming in. On Android only the visible part is decoded (OriginalImage).
//
// Pure functions, tested with Node.

export const PREVIEW_LONG = 1600;
// Batas cadangan (tanpa pembaca per bagian): lebih besar dari ini dikecilkan, supaya memori aman.
export const WHOLE_LONG = 4096;
export const WHOLE_PIXELS = 16_000_000;
const LOCAL_BETTER = 2048;

/** Largest size within `longMax` on the long side and `pixelMax` in area, never upscaled. */
export function fitWithin(w, h, longMax, pixelMax = Infinity) {
  if (!(w > 0) || !(h > 0)) return null;
  const scale = Math.min(1, longMax / Math.max(w, h), Math.sqrt(pixelMax / (w * h)));
  return {
    w: Math.max(1, Math.round(w * scale)),
    h: Math.max(1, Math.round(h * scale)),
    scaled: scale < 1,
  };
}

const onPhone = (uri) => /^(file|content):/.test(uri || '');

/** What the feed loads. */
export function previewFor(img) {
  const fit = fitWithin(img.width, img.height, PREVIEW_LONG);
  return { uri: img.uri, w: fit?.w, h: fit?.h };
}

/** What "original" loads. */
export const originalFor = (img) => ({
  uri: img.originalUri || img.uri,
  w: img.width,
  h: img.height,
});

/** Aman dimuat utuh ke memori? */
export const fitsWhole = (w, h) => !fitWithin(w, h, WHOLE_LONG, WHOLE_PIXELS)?.scaled;

/** True when "original" would show more than the preview (so HD is worth offering). */
export const hasBetterOriginal = (img) =>
  img.originalUri
    ? img.originalUri !== img.uri
    : onPhone(img.uri) && Math.max(img.width || 0, img.height || 0) > LOCAL_BETTER;
