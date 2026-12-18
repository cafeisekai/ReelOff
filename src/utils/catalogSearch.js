// Search over the local catalog (see utils/catalog.js). Pure functions: the entries come
// in as an array, each tagged with `src` (the channel or thread it belongs to).
import { parsePart } from './playlist.js';

/** Lower-case, no accents, separators ("-", "_", ".", brackets) turned into single spaces. */
export function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s._\-[\]()]+/g, ' ')
    .trim();
}

export const tokensOf = (query) => {
  const n = normalize(query);
  return n ? n.split(' ') : [];
};

// Snowflakes are compared as numbers without BigInt: same length first, then as text.
const newer = (a, b) => (a.length !== b.length ? b.length - a.length : b < a ? -1 : b > a ? 1 : 0);

/** Entries whose file name (or text) contains every word of the query. */
export function searchEntries(entries, query) {
  const words = tokensOf(query);
  if (!words.length) return [];
  const phrase = words.join(' ');
  const out = [];
  for (const e of entries) {
    const hay = e._n || (e._n = normalize(`${e.f} ${e.c || ''}`));
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 1;
    if (hay.includes(phrase)) score += 2;
    if (hay.startsWith(words[0])) score += 1;
    out.push({ entry: e, score });
  }
  return out;
}

/** Threads whose name contains every word of the query ("dailymotion", "thomas shelby"). */
export function searchThreads(threads, query) {
  const words = tokensOf(query);
  if (!words.length) return [];
  return threads.filter((t) => {
    const hay = normalize(t.name);
    return words.every((w) => hay.includes(w));
  });
}

const groupKey = (e) => `${e.src}|${e.b}`;

/**
 * Folds matches into results:
 * - 'playlist': videos that are explicit parts of one video (two or more) -> one result;
 * - 'album': numbered pictures of one set (two or more) -> one result;
 * - 'video' / 'image': everything else, one result each.
 * `all` (every loaded entry) is used to give a playlist/album its whole content, not only
 * the parts that matched the words typed. Results are ordered by relevance, then newest.
 */
export function groupResults(matches, all) {
  const wanted = new Set();
  for (const { entry: e } of matches) if (e.n != null && e.b) wanted.add(groupKey(e));
  const members = new Map();
  for (const e of all) {
    if (e.n == null || !e.b || !wanted.has(groupKey(e))) continue;
    if (!members.has(groupKey(e))) members.set(groupKey(e), []);
    members.get(groupKey(e)).push(e);
  }

  const seen = new Set();
  const results = [];
  for (const { entry: e, score } of matches) {
    const key = e.n != null && e.b ? groupKey(e) : null;
    const set = key ? (members.get(key) || []).filter((m) => m.k === e.k) : [];
    const isSeries = e.k === 'v' ? e.s && set.length > 1 : set.length > 1;
    if (key && isSeries) {
      const id = `${e.k}:${key}`;
      if (seen.has(id)) {
        const g = results.find((r) => r.id === id);
        if (g) g.score = Math.max(g.score, score);
        continue;
      }
      seen.add(id);
      const ordered = [...set].sort((a, b) => a.n - b.n);
      results.push({
        id,
        type: e.k === 'v' ? 'playlist' : 'album',
        src: e.src,
        title: parsePart(ordered[0].f)?.title || ordered[0].f,
        count: ordered.length,
        entries: ordered,
        score,
        latest: ordered.reduce((m, x) => (newer(x.m, m) < 0 ? x.m : m), ordered[0].m),
      });
    } else {
      results.push({
        id: e.i,
        type: e.k === 'v' ? 'video' : 'image',
        src: e.src,
        title: e.f,
        count: 1,
        entries: [e],
        score,
        latest: e.m,
      });
    }
  }
  return results.sort((a, b) => b.score - a.score || newer(a.latest, b.latest));
}

/**
 * Compares two names the way a person counts: "Ep 2" before "Ep 10", letters without regard
 * to case. Digits are compared as numbers, so the zero-padding of "Ep.01" does not matter.
 */
export function naturalCompare(a, b) {
  const pa =
    String(a)
      .toLowerCase()
      .match(/\d+|\D+/g) || [];
  const pb =
    String(b)
      .toLowerCase()
      .match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === y) continue;
    const nx = /^\d/.test(x);
    const ny = /^\d/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d) return d;
    } else {
      const c = x < y ? -1 : 1;
      return c;
    }
  }
  return pa.length - pb.length;
}

/** Orders results: 'name' (natural order, the default), 'new' (newest first), 'relevance'. */
export function sortResults(groups, mode) {
  const list = [...groups];
  if (mode === 'name') {
    return list.sort((a, b) => naturalCompare(a.title, b.title) || newer(a.latest, b.latest));
  }
  if (mode === 'new') return list.sort((a, b) => newer(a.latest, b.latest));
  return list;
}

/**
 * The results as a play list, in the order given. Every item is a "stub": what is known
 * from the catalog, with no link yet (links expire; they are fetched when a stub comes near
 * the screen). A playlist result is spread into its parts, in part order; an album stays one
 * item (a carousel); everything else is one item.
 */
export function playItemsOf(groups) {
  const out = [];
  for (const g of groups) {
    if (g.type === 'playlist') {
      for (const e of g.entries) {
        out.push({
          id: e.i,
          groupId: g.id,
          stub: true,
          kind: 'video',
          filename: e.f,
          src: e.src,
          entries: [e],
        });
      }
    } else if (g.type === 'album') {
      out.push({
        id: `dcg-${g.entries[0].i}`,
        groupId: g.id,
        stub: true,
        kind: 'image',
        filename: g.title,
        src: g.src,
        album: true,
        entries: g.entries,
      });
    } else {
      const e = g.entries[0];
      out.push({
        id: e.i,
        groupId: g.id,
        stub: true,
        kind: g.type === 'video' ? 'video' : 'image',
        filename: e.f,
        src: g.src,
        entries: [e],
      });
    }
  }
  return out;
}

/** Which stubs around `index` still need a link (not resolved, not failed, not asked yet). */
export function stubsToResolve(list, index, asking, { before = 2, after = 6 } = {}) {
  const out = [];
  for (let i = Math.max(0, index - before); i <= Math.min(list.length - 1, index + after); i++) {
    const item = list[i];
    if (item.stub && !item.failed && !asking.has(item.id)) out.push(item);
  }
  return out;
}
