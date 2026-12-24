// Two quality levels for pictures.
//
// "Preview" is what the feed shows: the 1600 px copy made by the VPS (`uri`).
// "Original" is what the HD button (and zooming in) loads: the file itself (`originalUri`).
// A picture too big to decode whole (a photo of 48 megapixels would need nearly 200 MB of
// memory) is left to the image library to scale down (`fullDecode: false`).
//
// Pure functions, tested with Node.

export const ORIGINAL_LONG = 4096;
export const ORIGINAL_PIXELS = 16_000_000;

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

/** What the feed loads. */
export function previewFor(img) {
  return { uri: img.uri, w: img.width, h: img.height, resized: !!img.originalUri };
}

/** What "original" loads. */
export function originalFor(img) {
  const fit = fitWithin(img.width, img.height, ORIGINAL_LONG, ORIGINAL_PIXELS);
  return {
    uri: img.originalUri || img.uri,
    w: img.width,
    h: img.height,
    resized: false,
    fullDecode: !fit || !fit.scaled,
  };
}

/** True when "original" would show something different from the preview (so HD is worth offering). */
export const hasBetterOriginal = (img) => {
  const p = previewFor(img);
  const o = originalFor(img);
  return o.uri !== p.uri || o.fullDecode !== (p.resized ? true : o.fullDecode);
};
