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
