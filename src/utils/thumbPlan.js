/**
 * Which cached thumbnails to delete so the cache fits again. `index` is
 * { key: { size, t } } (size in bytes, t = last time it was used). Nothing is deleted
 * while the total is within `limit`; once it is over, the least recently used go first
 * until the total is down to `target`, so it does not trim on every single insert.
 */
export function planEviction(index, limit, target) {
  let total = 0;
  for (const v of Object.values(index)) total += v.size;
  if (total <= limit) return [];
  const oldestFirst = Object.entries(index).sort((a, b) => a[1].t - b[1].t);
  const out = [];
  for (const [key, v] of oldestFirst) {
    if (total <= target) break;
    out.push(key);
    total -= v.size;
  }
  return out;
}
