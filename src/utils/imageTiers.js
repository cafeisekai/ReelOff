// Two quality levels for pictures.
//
// "Preview" is what the feed shows: a copy no bigger than PREVIEW_LONG px, made by Discord's
// media proxy, so scrolling through hundreds of pictures is quick and light on data and memory.
// "Original" is what the HD button (and zooming in) loads: the file itself when it can be
// decoded whole without risk, otherwise the largest copy that can (a picture of 48 megapixels
// would need nearly 200 MB of memory, and phones refuse to draw bitmaps above 100 MB or
// wider than their GPU texture), so a big photo opens at up to 4096 px instead of at screen size.
//
// Pure functions, tested with Node.

export const PREVIEW_LONG = 1600;
export const ORIGINAL_LONG = 4096;
export const ORIGINAL_PIXELS = 16_000_000;

const PROXY = /^https:\/\/media\.discordapp\.net\//;
export const isAnimated = (name) => /\.(gif|apng)$/i.test(name || '');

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

const resized = (proxy, w, h) =>
  `${proxy}${proxy.includes('?') ? '&' : '?'}format=webp&width=${w}&height=${h}`;

const canResize = (img) => PROXY.test(img.posterUri || '') && !isAnimated(img.filename);

/** What the feed loads: a resized copy when the picture is much bigger than a screen. */
export function previewFor(img) {
  const whole = { uri: img.uri, w: img.width, h: img.height, resized: false };
  // Cloud: `uri` sudah pratinjau buatan VPS, file aslinya ada di `originalUri`.
  if (img.originalUri) return { ...whole, resized: true };
  if (!canResize(img)) return whole;
  const fit = fitWithin(img.width, img.height, PREVIEW_LONG);
  if (!fit || !fit.scaled) return whole;
  return { uri: resized(img.posterUri, fit.w, fit.h), w: fit.w, h: fit.h, resized: true };
}

/**
 * What "original" loads. `fullDecode` says the picture can be shown at its own resolution;
 * it is false only when the file is too big to decode whole and cannot be resized (the viewer
 * then lets the image library scale it down, as before).
 */
export function originalFor(img) {
  const fit = fitWithin(img.width, img.height, ORIGINAL_LONG, ORIGINAL_PIXELS);
  if (img.originalUri) {
    const fullDecode = !fit || !fit.scaled;
    return { uri: img.originalUri, w: img.width, h: img.height, resized: false, fullDecode };
  }
  if (!fit) return { uri: img.uri, w: img.width, h: img.height, resized: false, fullDecode: true };
  if (!fit.scaled)
    return { uri: img.uri, w: img.width, h: img.height, resized: false, fullDecode: true };
  if (canResize(img)) {
    return {
      uri: resized(img.posterUri, fit.w, fit.h),
      w: fit.w,
      h: fit.h,
      resized: true,
      fullDecode: true,
    };
  }
  return { uri: img.uri, w: img.width, h: img.height, resized: false, fullDecode: false };
}

/** True when "original" would show something different from the preview (so HD is worth offering). */
export const hasBetterOriginal = (img) => {
  const p = previewFor(img);
  const o = originalFor(img);
  return o.uri !== p.uri || o.fullDecode !== (p.resized ? true : o.fullDecode);
};
