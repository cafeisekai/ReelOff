// Catalog files on the phone (see utils/catalog.js). One folder per source:
//   catalog/<sourceId>/state.json   where the sync stands
//   catalog/<sourceId>/s00000.json  the entries found, appended in chunks, never rewritten
import { Directory, File, Paths } from 'expo-file-system';

import { mergeSegments } from './catalog';

const root = () => new Directory(Paths.document, 'catalog');
const dirOf = (id) => new Directory(root(), String(id));

function ensure(dir) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function writeText(file, text) {
  if (!file.exists) file.create();
  file.write(text);
}

// Entries noticed while browsing that the sync has not reached yet (see useCatalog.noteItems).
// Kept in one small file per source, loaded once per session.
const live = new Map(); // sourceId -> Map(entryId -> entry)

async function liveOf(id) {
  if (live.has(id)) return live.get(id);
  const map = new Map();
  const file = new File(dirOf(id), 'live.json');
  if (file.exists) {
    try {
      for (const e of JSON.parse(await file.text())) map.set(e.i, e);
    } catch (_) {
      /* damaged: start empty */
    }
  }
  live.set(id, map);
  return map;
}

export const catalogStore = {
  /** Adds entries not seen before; returns how many were new. */
  async addLive(id, entries) {
    const map = await liveOf(id);
    let added = 0;
    for (const e of entries) {
      if (map.has(e.i)) continue;
      map.set(e.i, e);
      added += 1;
    }
    if (added)
      writeText(new File(ensure(dirOf(id)), 'live.json'), JSON.stringify([...map.values()]));
    return added;
  },

  async loadState(id) {
    const file = new File(dirOf(id), 'state.json');
    if (!file.exists) return null;
    try {
      return JSON.parse(await file.text());
    } catch (_) {
      return null; // a half-written file: start that source over
    }
  },

  async saveState(id, state) {
    writeText(new File(ensure(dirOf(id)), 'state.json'), JSON.stringify(state));
  },

  async appendSegment(id, seq, entries) {
    const name = `s${String(seq).padStart(5, '0')}.json`;
    writeText(new File(ensure(dirOf(id)), name), JSON.stringify(entries));
  },

  /** Every entry saved for a source (used by search and playlists). */
  async loadEntries(id) {
    const dir = dirOf(id);
    if (!dir.exists) return [];
    const files = dir
      .list()
      .filter((f) => f instanceof File && /^s\d+\.json$/.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const segments = [];
    for (const f of files) {
      try {
        segments.push(JSON.parse(await f.text()));
      } catch (_) {
        /* skip a damaged chunk */
      }
    }
    segments.push([...(await liveOf(id)).values()]);
    return mergeSegments(segments);
  },

  clearAll() {
    live.clear();
    const dir = root();
    if (dir.exists) dir.delete();
  },
};
