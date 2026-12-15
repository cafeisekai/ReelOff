// In-memory index of split videos ("series"): which part numbers exist for each one in
// each source. Built from the local catalog in the background, kept current by the sync and
// by what the feed loads. It answers two cheap questions without touching the disk:
// how many parts a video has, and whether a part is "the cover" (the first one).
//
// Only the part numbers are kept (a few bytes per part), not the entries themselves.

const series = new Map(); // `${sourceId}|${base}` -> Set of part numbers
let building = null; // promise while a build is running
let ready = false;
let builtKey = '';

const keyOf = (sourceId, base) => `${sourceId}|${base}`;

function add(sourceId, base, n) {
  const key = keyOf(sourceId, base);
  if (!series.has(key)) series.set(key, new Set());
  series.get(key).add(n);
}

/** { min, count } of a series, or null when nothing is known about it. */
export function seriesInfo(sourceId, base) {
  const set = series.get(keyOf(sourceId, base));
  if (!set || !set.size) return null;
  return { min: Math.min(...set), count: set.size };
}

/** Counts a media item (feed or sync) towards its series. Only explicit parts count. */
export function noteItem(item) {
  if (item.kind === 'video' && item.partStrong && item.partNo != null && item.partBase) {
    add(item.channelId, item.partBase, item.partNo);
  }
}

/**
 * True for a part that should stay out of the feed because its series has a first part
 * that stands for it. Parts of unknown or single-part series are never hidden.
 */
export function shouldHidePart(item) {
  if (item.kind !== 'video' || !item.partStrong || item.partNo == null) return false;
  const info = seriesInfo(item.channelId, item.partBase);
  return !!info && info.count > 1 && item.partNo > info.min;
}

/** Reads the catalog of every source once (per set of sources) into the index. */
export function build(sources, loadEntries) {
  const key = sources.map((s) => s.id).join(',');
  if (key === builtKey) return building || Promise.resolve();
  builtKey = key;
  ready = false;
  building = (async () => {
    for (const source of sources) {
      let entries = [];
      try {
        entries = await loadEntries(source.id);
      } catch (_) {
        /* a source without a catalog yet */
      }
      for (const e of entries) {
        if (e.k === 'v' && e.s && e.n != null && e.b) add(source.id, e.b, e.n);
      }
    }
    ready = true;
  })().finally(() => {
    building = null;
  });
  return building;
}

/** Waits for a running build, at most `ms`. Returns at once when nothing is being built. */
export function whenReady(ms) {
  if (ready || !building) return Promise.resolve();
  return Promise.race([building, new Promise((resolve) => setTimeout(resolve, ms))]);
}

export function reset() {
  series.clear();
  ready = false;
  building = null;
  builtKey = '';
}
