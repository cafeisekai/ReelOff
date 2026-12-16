// Tiny thumbnails for the search results, kept in the app's cache folder.
//
// The catalog has no links (they expire), so a thumbnail needs a fresh look at the message:
// that is only done for rows that are on screen, rows next to each other share requests,
// and the small picture (about 200 px wide, from Discord's own media proxy) is saved as a
// file. The next search shows it at once, offline too. The folder is capped at LIMIT: past
// it, the least recently used thumbnails go first. It is a cache: it can be deleted at any
// time and is not part of backups.
import { Directory, File, Paths } from 'expo-file-system';

import { resolveEntries } from './discord';
import { planEviction } from './thumbPlan';

const LIMIT = 30 * 1024 * 1024;
const TARGET = 24 * 1024 * 1024;
const MAX_BATCH = 8; // rows served by one round of requests
const GAP_MS = 250;

const root = () => new Directory(Paths.cache, 'thumbs');
const safe = (key) => String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
const fileOf = (key) => new File(root(), `${safe(key)}.jpg`);

let index = null; // { key: { size, t } }
const memory = new Map(); // key -> file uri, for this session
const failed = new Set(); // keys that did not work this session: not asked again
const inflight = new Map(); // key -> promise
const queue = [];
let working = false;
let saveTimer = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ensureDir() {
  const dir = root();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

async function loadIndex() {
  if (index) return index;
  index = {};
  const dir = ensureDir();
  const saved = new File(dir, 'index.json');
  if (saved.exists) {
    try {
      index = JSON.parse(await saved.text());
      return index;
    } catch (_) {
      index = {};
    }
  }
  // No usable index: rebuild it from the files that are there.
  for (const f of dir.list()) {
    if (f instanceof File && f.name.endsWith('.jpg')) {
      index[f.name.slice(0, -4)] = { size: f.size, t: 0 };
    }
  }
  return index;
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      const file = new File(ensureDir(), 'index.json');
      if (!file.exists) file.create();
      file.write(JSON.stringify(index));
    } catch (_) {
      /* the index is rebuilt from the files next time */
    }
  }, 3000);
}

function trim() {
  for (const key of planEviction(index, LIMIT, TARGET)) {
    try {
      const f = fileOf(key);
      if (f.exists) f.delete();
    } catch (_) {
      /* ignore */
    }
    delete index[key];
    memory.delete(key);
  }
}

/** The saved thumbnail's address if it is already in memory this session (no disk access). */
export const peekThumb = (key) => memory.get(key) || null;

async function cachedUri(key) {
  if (memory.has(key)) return memory.get(key);
  await loadIndex();
  const hit = index[safe(key)];
  const file = fileOf(key);
  if (!hit || !file.exists) return null;
  hit.t = Date.now();
  scheduleSave();
  memory.set(key, file.uri);
  return file.uri;
}

async function save(key, url) {
  await loadIndex();
  const file = fileOf(key);
  ensureDir();
  if (file.exists) file.delete();
  await File.downloadFileAsync(url, file);
  if (!file.exists || file.size === 0) {
    if (file.exists) file.delete();
    return null;
  }
  index[safe(key)] = { size: file.size, t: Date.now() };
  memory.set(key, file.uri);
  trim();
  scheduleSave();
  return file.uri;
}

async function work() {
  if (working) return;
  working = true;
  try {
    while (queue.length) {
      const first = queue.shift();
      // Rows of the same channel/thread go together: their messages are often close, so
      // one request can serve several of them.
      const batch = [first];
      for (let i = 0; i < queue.length && batch.length < MAX_BATCH; ) {
        if (queue[i].source.id === first.source.id) batch.push(...queue.splice(i, 1));
        else i++;
      }
      let byId = new Map();
      try {
        const items = await resolveEntries(
          first.token,
          first.source,
          batch.map((j) => j.entry)
        );
        byId = new Map(items.map((it) => [it.id, it]));
      } catch (_) {
        /* the whole batch fails below */
      }
      for (const job of batch) {
        let uri = null;
        try {
          const url = byId.get(job.entry.i)?.thumbUri;
          if (url) uri = await save(job.key, url);
        } catch (_) {
          uri = null;
        }
        if (!uri) failed.add(job.key);
        inflight.delete(job.key);
        job.resolve(uri);
      }
      await sleep(GAP_MS);
    }
  } finally {
    working = false;
  }
}

/**
 * The thumbnail of `entry` (a catalog entry of `source`) as a file address, or null when
 * there is none (the message is gone, no preview, offline...). Reads the cache first, then
 * asks Discord through a small queue.
 */
export async function getThumb(key, entry, source, token) {
  const hit = await cachedUri(key);
  if (hit) return hit;
  if (failed.has(key) || !token) return null;
  if (inflight.has(key)) return inflight.get(key);
  const promise = new Promise((resolve) => {
    queue.push({ key, entry, source, token, resolve });
  });
  inflight.set(key, promise);
  work();
  return promise;
}

export async function thumbStats() {
  await loadIndex();
  const values = Object.values(index);
  return { count: values.length, bytes: values.reduce((n, v) => n + v.size, 0) };
}

export async function clearThumbs() {
  queue.splice(0).forEach((j) => j.resolve(null));
  inflight.clear();
  memory.clear();
  failed.clear();
  index = {};
  const dir = root();
  if (dir.exists) dir.delete();
}
