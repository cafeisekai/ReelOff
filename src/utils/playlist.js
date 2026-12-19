// Playlists for split uploads. Discord caps an upload at 500 MB, so a long video is cut
// into parts ("movie_part1.mp4", "movie_part2.mp4", ...). The parts are recognised by
// their file names, so nothing has to be set up: play one and the next part follows.
//
// Plain data + pure functions (no React, no network) so it can be tested with Node.

const SEP = '[\\s._-]';
// "(2 of 5)", "2-of-5", "2/5", "2 dari 5"
const OF_RE = new RegExp(
  `^(.*?)${SEP}*\\(?(\\d{1,3})${SEP}*(?:of|dari|/)${SEP}*(\\d{1,3})\\)?$`,
  'i'
);
// "part2", "movie_part 02", "[Pt.3]", "bagian-4", "movie p2", "disc1". The short words need a
// separator before them so ordinary names ending in "p3" or "cd2" are not taken for parts.
const WORD_RE = new RegExp(
  `^(.*?)(?:${SEP}*\\(|${SEP}*\\[|${SEP}+)?(?:part|bagian)${SEP}*0*(\\d{1,3})[\\])]*$|` +
    `^(.*?)(?:${SEP}+|\\(|\\[)(?:pt|bag|vol|cd|disc|p)${SEP}*0*(\\d{1,3})[\\])]*$`,
  'i'
);
// A bare number after a separator: "movie_02", "movie - 3", "movie (2)". Too common in
// ordinary names to show as a part, but good enough to continue to the next number.
// The second form reads "img-1000" and up: `rname` widens its numbers to 4 digits when a
// folder holds thousands of files. It only applies after a hyphen, so camera names such as
// "IMG_2034" or "IMG-20240101-WA0001" are not taken for a numbered set.
const NUMBER_RE = /^(.*?)(?:[\s._-]+|\()0*(\d{1,3})\)?$|^(.*?)-(\d{4,5})$/;

const tidy = (text) =>
  text
    .toLowerCase()
    .replace(/[\s._\-[\]()]+/g, ' ')
    .trim();

/**
 * Reads the part number out of a file name.
 * Returns null, or { base, title, n, total, strong }:
 * - `base`: the name without the part marker (the same for every part of one video),
 *   lower-cased and tidied; `title` is the same name as written,
 * - `n`: the part number, `total`: how many parts when the name says so (else undefined),
 * - `strong`: the name explicitly says "part"/"of"; a bare trailing number is not strong.
 */
export function parsePart(filename) {
  if (!filename) return null;
  const name = String(filename)
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .trim();

  const make = (base, n, total, strong) => {
    const key = tidy(base);
    const part = Number(n);
    if (key.length < 2 || !(part >= 0)) return null;
    // `title` keeps the original capitalisation, for showing the video's name.
    const title = base.replace(/[\s._-]+$/, '').trim();
    return { base: key, title, n: part, total: total ? Number(total) : undefined, strong };
  };

  let m = name.match(OF_RE);
  if (m) return make(m[1], m[2], m[3], true);
  m = name.match(WORD_RE);
  if (m) return make(m[1] ?? m[3], m[2] ?? m[4], undefined, true);
  m = name.match(NUMBER_RE);
  if (m) return make(m[1] ?? m[3], m[2] ?? m[4], undefined, false);
  return null;
}

/** The fields parsePart() adds to a feed item. */
export function partFields(filename) {
  const part = parsePart(filename);
  return part
    ? { partBase: part.base, partNo: part.n, partTotal: part.total, partStrong: part.strong }
    : {};
}

/** Parts of one video, in order, one item per part number. */
export function sortParts(items, base) {
  const byNumber = new Map();
  for (const it of items) {
    if (it.partNo == null || it.partBase !== base) continue;
    if (!byNumber.has(it.partNo)) byNumber.set(it.partNo, it);
  }
  return [...byNumber.values()].sort((a, b) => a.partNo - b.partNo);
}

/** True when `parts` (sorted) is probably missing something nearby. */
export function looksIncomplete(parts) {
  if (!parts.length) return false;
  const total = Math.max(0, ...parts.map((p) => p.partTotal || 0));
  if (total) return parts.length < total;
  const first = parts[0].partNo;
  const last = parts[parts.length - 1].partNo;
  return first > 1 || last - first + 1 > parts.length;
}

/**
 * The part to play after `current`. For a name that only ends in a number ("clip_3") the
 * next number has to follow directly, so unrelated clips are not chained by accident.
 */
export function nextPart(parts, current) {
  if (current?.partNo == null) return null;
  const later = parts
    .filter((p) => p.id !== current.id && p.partNo > current.partNo)
    .sort((a, b) => a.partNo - b.partNo);
  const next = later[0] || null;
  if (next && !current.partStrong && next.partNo !== current.partNo + 1) return null;
  return next;
}

/** Label for a part in the drop-down. */
export function partLabel(p) {
  return `Part ${p.partNo}${p.partTotal ? ` / ${p.partTotal}` : ''}`;
}

// Numbers of one picture set may skip a little (a deleted picture): two pictures belong
// to the same album when their numbers are at most this far apart.
export const ALBUM_MAX_STEP = 3;

/**
 * Numbered images ("pic-001.jpg", "pic-002.jpg", ...) of one channel become a single
 * carousel item: the images whose names differ only by number (with gaps of at most
 * ALBUM_MAX_STEP) are folded into one item with `images`, placed where the first of them
 * was. A lone image, or a number too far from the others, stays a normal item.
 */
export function groupImageRuns(items) {
  const byName = new Map();
  items.forEach((item, at) => {
    if (item.kind !== 'image' || item.partNo == null || item.images) return;
    const key = `${item.channelId}|${item.partBase}`;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push({ item, at });
  });

  const carouselAt = new Map(); // index in `items` -> carousel item
  const folded = new Set(); // indexes of the images that went into a carousel

  const closeRun = (run) => {
    if (run.length < 2) return;
    const first = run[0].item;
    const anchor = Math.min(...run.map((r) => r.at));
    carouselAt.set(anchor, {
      ...first,
      id: `dcg-${first.id}`,
      images: run.map(({ item: im }) => ({
        id: im.id,
        uri: im.uri,
        posterUri: im.posterUri,
        thumbUri: im.thumbUri,
        width: im.width,
        height: im.height,
        size: im.size,
        filename: im.filename,
        messageId: im.messageId,
        partNo: im.partNo,
      })),
    });
    run.forEach((r) => folded.add(r.at));
  };

  for (const members of byName.values()) {
    const ordered = [...members].sort((a, b) => a.item.partNo - b.item.partNo);
    let run = [];
    for (const m of ordered) {
      const last = run[run.length - 1];
      if (last && m.item.partNo === last.item.partNo) continue; // same number twice: keep the first
      if (last && m.item.partNo - last.item.partNo > ALBUM_MAX_STEP) {
        closeRun(run);
        run = [];
      }
      run.push(m);
    }
    closeRun(run);
  }

  const out = [];
  items.forEach((item, at) => {
    if (carouselAt.has(at)) out.push(carouselAt.get(at));
    else if (!folded.has(at)) out.push(item);
  });
  return out;
}

/**
 * Catalog entries (all pictures of one numbered set) that complete an album which holds
 * the numbers `haveNumbers`: the other members of the same run, by the same gap rule as
 * groupImageRuns. In order, without the ones already held.
 */
export function expandRun(haveNumbers, entries) {
  const have = new Set(haveNumbers);
  if (!have.size) return [];
  const byNumber = new Map();
  for (const e of entries) if (e.n != null && !byNumber.has(e.n)) byNumber.set(e.n, e);
  const numbers = [...new Set([...byNumber.keys(), ...have])].sort((a, b) => a - b);
  const runs = [];
  let run = [];
  for (const n of numbers) {
    if (run.length && n - run[run.length - 1] > ALBUM_MAX_STEP) {
      runs.push(run);
      run = [];
    }
    run.push(n);
  }
  runs.push(run);
  const mine = runs.find((r) => r.some((n) => have.has(n))) || [];
  return mine.filter((n) => !have.has(n) && byNumber.has(n)).map((n) => byNumber.get(n));
}
