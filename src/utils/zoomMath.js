const MIN_LIMIT = 4;
const MAX_LIMIT = 16;

/**
 * How far a picture may be zoomed in. 1:1 (every pixel of the file on one pixel of the
 * screen) is where fine detail such as skin pores shows, so the limit is twice that, not a
 * fixed number: a 6000 px photo needs about 5.5x just to reach 1:1 on a phone, which a
 * fixed 4x never would. Never below 4x (small pictures) nor above 16x.
 * `fit` is how many screen pixels one picture pixel takes when the picture fits the frame.
 */
export function zoomLimit(naturalW, naturalH, boxW, boxH, density) {
  if (!naturalW || !naturalH || !boxW || !boxH || !density) return MIN_LIMIT;
  const fit = Math.min((boxW * density) / naturalW, (boxH * density) / naturalH);
  if (!(fit > 0)) return MIN_LIMIT;
  return Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, 2 / fit));
}
