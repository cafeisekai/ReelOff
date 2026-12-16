// Collections ("Koleksi"): named lists of saved videos, like TikTok's collections.
// "Disukai" (likes) is the built-in collection every double-tap / heart goes into.
//
// Everything here is plain data + pure functions so it can be tested without React.
// A saved video is stored as a small *record* that knows how to find the video again,
// never as a playable URL: Discord and PikPak links expire after hours, so they are
// looked up again when a collection is played (see HomeScreen.resolveRecord).

export const LIKED_ID = 'liked';
export const STORAGE_KEY = '@reeloff_collections_v1';
export const MAX_NAME = 40;

export function emptyState() {
  return {
    v: 1,
    collections: [{ id: LIKED_ID, name: 'Disukai', builtin: true, keys: [] }],
    records: {},
  };
}

/** Repairs whatever was read from storage so the rest of the code can trust its shape. */
export function normalizeState(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const records = raw.records && typeof raw.records === 'object' ? raw.records : {};
  const seen = new Set();
  const collections = [];
  for (const c of Array.isArray(raw.collections) ? raw.collections : []) {
    if (!c || typeof c.id !== 'string' || seen.has(c.id)) continue;
    seen.add(c.id);
    collections.push({
      id: c.id,
      name: cleanName(c.name) || (c.id === LIKED_ID ? 'Disukai' : 'Koleksi'),
      builtin: c.id === LIKED_ID,
      keys: (Array.isArray(c.keys) ? c.keys : []).filter((k) => records[k]),
    });
  }
  if (!seen.has(LIKED_ID)) collections.unshift(base.collections[0]);
  else collections.sort((a, b) => (a.id === LIKED_ID ? -1 : b.id === LIKED_ID ? 1 : 0));
  return prune({ v: 1, collections, records });
}

export function cleanName(name) {
  return (name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

/** The part of a feed item that is worth keeping. */
export function snapshot(item, now = Date.now()) {
  const remote = item.source === 'discord' || item.source === 'pikpak';
  return {
    key: item.id,
    source: item.source || 'gallery',
    kind: item.kind || 'video',
    filename: item.filename || '',
    caption: (item.caption || '').slice(0, 140),
    author: item.author,
    channelId: item.channelId,
    channelName: item.channelName,
    parentId: item.parentId,
    threadName: item.threadName,
    guildName: item.guildName,
    messageId: item.messageId,
    messageUrl: item.messageUrl,
    // A carousel of numbered pictures saves every picture (message + file id), so it comes
    // back as the whole album and not just its first picture.
    album:
      item.images?.length > 1 && item.images.every((im) => im.messageId)
        ? item.images.map((im) => ({ i: im.id, m: im.messageId }))
        : undefined,
    pikpakId: item.pikpakId,
    // Only gallery files have a stable address; remote links are looked up again.
    uri: remote ? undefined : item.uri,
    thumb: item.posterUri || (remote ? undefined : item.uri),
    width: item.width,
    height: item.height,
    savedAt: now,
  };
}

function prune(state) {
  const used = new Set();
  state.collections.forEach((c) => c.keys.forEach((k) => used.add(k)));
  const records = {};
  for (const k of Object.keys(state.records)) if (used.has(k)) records[k] = state.records[k];
  return Object.keys(records).length === Object.keys(state.records).length
    ? state
    : { ...state, records };
}

const mapCollection = (state, id, fn) => ({
  ...state,
  collections: state.collections.map((c) => (c.id === id ? fn(c) : c)),
});

export function has(state, id, key) {
  return !!state.collections.find((c) => c.id === id)?.keys.includes(key);
}

/** Adds (newest first). Adding something that is already there only moves it to the top. */
export function addTo(state, id, item, now = Date.now()) {
  if (!item?.id || !state.collections.some((c) => c.id === id)) return state;
  const key = item.id;
  const existing = state.records[key];
  const next = mapCollection(state, id, (c) => ({
    ...c,
    keys: [key, ...c.keys.filter((k) => k !== key)],
  }));
  return { ...next, records: { ...next.records, [key]: existing || snapshot(item, now) } };
}

export function removeFrom(state, id, key) {
  if (!has(state, id, key)) return state;
  return prune(mapCollection(state, id, (c) => ({ ...c, keys: c.keys.filter((k) => k !== key) })));
}

export function toggleIn(state, id, item, now = Date.now()) {
  return has(state, id, item?.id) ? removeFrom(state, id, item.id) : addTo(state, id, item, now);
}

let counter = 0;
export function newId(now = Date.now(), rand = Math.random) {
  counter = (counter + 1) % 1000;
  return `c-${now.toString(36)}${counter.toString(36)}${Math.floor(rand() * 1296).toString(36)}`;
}

/** Returns { state, id } — id is null when the name is empty. */
export function create(state, name, { now = Date.now(), rand = Math.random } = {}) {
  const clean = cleanName(name);
  if (!clean) return { state, id: null };
  const id = newId(now, rand);
  return {
    state: { ...state, collections: [...state.collections, { id, name: clean, keys: [] }] },
    id,
  };
}

export function rename(state, id, name) {
  const clean = cleanName(name);
  const target = state.collections.find((c) => c.id === id);
  if (!clean || !target || target.builtin) return state;
  return mapCollection(state, id, (c) => ({ ...c, name: clean }));
}

export function remove(state, id) {
  const target = state.collections.find((c) => c.id === id);
  if (!target || target.builtin) return state;
  return prune({ ...state, collections: state.collections.filter((c) => c.id !== id) });
}

/** Moves a collection up (-1) or down (+1) in the list. "Disukai" always stays first. */
export function move(state, id, delta) {
  const list = [...state.collections];
  const from = list.findIndex((c) => c.id === id);
  const to = from + delta;
  if (from < 0 || list[from].builtin || to < 1 || to >= list.length) return state;
  [list[from], list[to]] = [list[to], list[from]];
  return { ...state, collections: list };
}

export function recordsOf(state, id) {
  const c = state.collections.find((x) => x.id === id);
  return c ? c.keys.map((k) => state.records[k]).filter(Boolean) : [];
}

/** Keys that are saved in at least one collection other than "Disukai". */
export function savedKeySet(state) {
  const out = new Set();
  state.collections.forEach((c) => {
    if (!c.builtin) c.keys.forEach((k) => out.add(k));
  });
  return out;
}

export function likedKeySet(state) {
  return new Set(state.collections.find((c) => c.id === LIKED_ID)?.keys || []);
}

/** Records rotated so that `startKey` comes first (used when tapping a video in a collection). */
export function startingAt(records, startKey) {
  const i = records.findIndex((r) => r.key === startKey);
  return i <= 0 ? records : [...records.slice(i), ...records.slice(0, i)];
}

/** Turns a record of a local gallery video back into a feed item. */
export function galleryItemFromRecord(rec) {
  return {
    id: rec.key,
    kind: rec.kind,
    uri: rec.uri,
    filename: rec.filename,
    width: rec.width,
    height: rec.height,
  };
}
