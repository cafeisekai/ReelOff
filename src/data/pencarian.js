// Pencarian di HP: indeks, label berkelompok, nilai relevansi, saringan, dan urutan.
// Fungsi murni, diuji dengan Node (tools/uji/pencarian.mjs).
//
// Satu hasil = satu "unit": media tunggal, atau seluruh playlist (diwakili part pertama).
// Saringan dan kata dicocokkan per part; unit cocok bila salah satu part-nya cocok.
//
// Kunci pilihan label: 'l<id>' (label), 'd<jenis>' (Jenis), 'n<tipe>' (#uncategorized).

import { LABEL_TYPES, aliasOf, mediaType, playList } from './cloudData.js';
import { displayName } from './items.js';
import { labelText } from './negara.js';

export const GROUP_TYPES = ['dim', ...LABEL_TYPES];
// Di layar: character = "Pemeran", actor = "Kreator".
export const GROUP_TITLES = {
  dim: 'Jenis',
  country: 'Negara',
  character: 'Pemeran',
  actor: 'Kreator',
  tag: 'Tag',
};
export const SORTS = [
  { id: 'relevance', name: 'Relevansi' },
  { id: 'az', name: 'A-Z' },
  { id: 'new', name: 'Terbaru' },
  { id: 'old', name: 'Terlama' },
];
export const KINDS = [
  { id: 'all', name: 'Semua' },
  { id: 'video', name: 'Video' },
  { id: 'gif', name: 'GIF' },
  { id: 'image', name: 'Gambar' },
];
export const UNCATEGORIZED = 'uncategorized';

/** Huruf kecil tanpa tanda aksen. Tanda dakuten kana sengaja dibiarkan. */
export const normalize = (text) =>
  String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]/g, '')
    .toLowerCase();

// Kana, bopomofo, hangul, aksara Han (termasuk tambahan di luar BMP), dan Yi.
const CJK =
  /[\u1100-\u11ff\u2e80-\u2fdf\u3005-\u3007\u3040-\u30fa\u30fc-\u30ff\u3100-\u31bf\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\uff66-\uffdc]|[\ud840-\ud8bf]/;

/** Kata sudah cukup panjang untuk dicari: 3 huruf, atau 1 aksara CJK dan sejenisnya. */
export const enoughToSearch = (query) => {
  const q = String(query || '').replace(/\s+/g, '');
  return !q.startsWith('#') && (CJK.test(q) || Array.from(q).length >= 3);
};

/** 'chips' (label per kelompok), 'labels' (daftar label untuk #), atau 'results' (grid). */
export function viewMode(query, selected = []) {
  const q = String(query || '').trim();
  if (q.startsWith('#') && q.length > 1) return 'labels';
  return selected.length || enoughToSearch(q) ? 'results' : 'chips';
}

export const formatCount = (n) => (n > 999 ? '999+' : String(n));

/** Parameter open('search', …) menjadi pilihan awal. */
export function initialSelected({ labelId, dim, none } = {}) {
  if (labelId != null) return [`l${labelId}`];
  if (dim) return [`d${dim}`];
  return none ? [`n${none}`] : [];
}

// Pemisah kata di nama, termasuk tanda baca Jepang/Cina.
const SPLIT = /[\s._\-()[\]{}+,;:!?&'"#~\u3000-\u303f\u30fb\uff01-\uff0f]+/;

/* global Intl */
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Membangun indeks. `series` = seriesOf(db, hidden). */
export function buildIndex(db, series, hidden = new Set()) {
  const entries = new Map();
  const entry = (key, type, name, alias = []) => {
    let e = entries.get(key);
    if (!e) {
      const others = alias.map((a) => ({ name: a, norm: normalize(a) }));
      entries.set(key, (e = { key, type, name, norm: normalize(name), others }));
    }
    return e;
  };
  const folders = new Map();
  const folderOf = (id) => {
    if (!folders.has(id)) folders.set(id, normalize(db.folders[id]?.name));
    return folders.get(id);
  };

  const partOf = (m) => {
    const keys = [];
    const labels = [];
    const has = new Set();
    if (m.dim) {
      keys.push(`d${m.dim}`);
      labels.push(entry(`d${m.dim}`, 'dim', m.dim).norm);
    }
    for (const id of m.labels || []) {
      const label = db.labels[id];
      if (!label || !LABEL_TYPES.includes(label.type)) continue;
      has.add(label.type);
      keys.push(`l${id}`);
      const e = entry(`l${id}`, label.type, label.name, aliasOf(label));
      labels.push(e.norm, ...e.others.map((o) => o.norm));
    }
    for (const type of LABEL_TYPES) {
      if (has.has(type)) continue;
      keys.push(`n${type}`);
      entry(`n${type}`, type, UNCATEGORIZED);
    }
    const stem = normalize(String(m.name || '').replace(/\.[a-z0-9]{2,5}$/i, ''));
    return {
      m,
      stem,
      title: normalize(displayName({ filename: m.name, partNo: m.part_no ?? undefined })),
      words: stem.split(SPLIT).filter(Boolean),
      labels,
      folder: folderOf(m.folder_id),
      type: mediaType(m),
      keys,
    };
  };

  const units = [];
  const done = new Set();
  for (const m of Object.values(db.media)) {
    if (hidden.has(m.id)) continue;
    const list = m.part_no != null ? series.get(m.series_id) : null;
    if (list && done.has(m.series_id)) continue;
    if (list) done.add(m.series_id);
    const parts = (list || [m]).map(partOf);
    const first = parts[0].m;
    units.push({ id: first.id, first, parts, time: first.created_at || 0 });
  }

  // Urutan nama dan tanggal dihitung sekali, supaya tiap pencarian hanya membandingkan angka.
  const names = new Map(
    units.map((u) => [
      u,
      displayName({ filename: u.first.name, partNo: u.first.part_no ?? undefined }),
    ])
  );
  [...units]
    .sort((a, b) => collator.compare(names.get(a), names.get(b)))
    .forEach((u, i) => (u.az = i));
  [...units].sort((a, b) => b.time - a.time || a.az - b.az).forEach((u, i) => (u.newest = i));
  // #uncategorized selalu di belakang.
  [...entries.values()]
    .sort(
      (a, b) => a.key.startsWith('n') - b.key.startsWith('n') || collator.compare(a.name, b.name)
    )
    .forEach((e, i) => (e.order = i));

  const index = { units, entries };
  index.counts = search(index).counts;
  index.groups = groupLabels(index, index.counts);
  return index;
}

const cache = new WeakMap();

/** Indeks dibangun sekali per daftar (dan per perubahan media tersembunyi). */
export function getIndex(db, series, hidden) {
  const saved = cache.get(db);
  if (saved && saved.hidden === hidden) return saved.index;
  const index = buildIndex(db, series, hidden);
  cache.set(db, { hidden, index });
  return index;
}

/** Nilai terbaik satu kata pada satu part; 0 bila tidak cocok di mana pun. */
function wordScore(part, word) {
  if (part.stem === word || part.title === word) return 100;
  if (part.stem.startsWith(word)) return 80;
  if (part.words.some((w) => w.startsWith(word))) return 60;
  if (part.stem.includes(word)) return 40;
  if (part.labels.some((l) => l.includes(word))) return 20;
  return part.folder.includes(word) ? 10 : 0;
}

function partScore(part, words) {
  let total = 0;
  for (const word of words) {
    const score = wordScore(part, word);
    if (!score) return -1;
    total += score;
  }
  return total;
}

const BY = {
  relevance: (a, b) => b.score - a.score || a.unit.newest - b.unit.newest,
  az: (a, b) => a.unit.az - b.unit.az,
  new: (a, b) => a.unit.newest - b.unit.newest,
  old: (a, b) => b.unit.newest - a.unit.newest,
};

/**
 * Cari + saring. `selected` = kunci label yang semuanya harus cocok.
 * Kembalikan { results: [unit], counts: Map kunci -> jumlah hasil yang punya label itu }.
 */
export function search(
  index,
  { query = '', selected = [], type = 'all', sort = 'relevance' } = {}
) {
  const words = normalize(query)
    .split(/\s+/)
    .map((w) => w.replace(/^#+/, ''))
    .filter(Boolean);
  const found = [];
  const counts = new Map();
  const count = (key) => counts.set(key, (counts.get(key) || 0) + 1);
  for (const unit of index.units) {
    let best = -1;
    let keys = null;
    for (const part of unit.parts) {
      if (type !== 'all' && part.type !== type) continue;
      if (selected.length && !selected.every((k) => part.keys.includes(k))) continue;
      const score = partScore(part, words);
      if (score < 0) continue;
      if (score > best) best = score;
      if (unit.parts.length === 1) part.keys.forEach(count);
      else {
        keys = keys || new Set();
        for (const k of part.keys) keys.add(k);
      }
    }
    if (best < 0) continue;
    keys?.forEach(count);
    found.push({ unit, score: best });
  }
  found.sort(BY[sort] || BY.relevance);
  return { results: found.map((f) => f.unit), counts };
}

/**
 * Label per kelompok: [{ type, title, items: [{ key, name, count }] }], A-Z dengan
 * #uncategorized paling belakang. `keep` (kunci terpilih) tetap ada walau jumlahnya 0.
 */
export function groupLabels(index, counts, keep = []) {
  const list = [...index.entries.values()]
    .filter((e) => counts.get(e.key) || keep.includes(e.key))
    .sort((a, b) => a.order - b.order);
  return GROUP_TYPES.map((type) => ({
    type,
    title: GROUP_TITLES[type],
    items: list
      .filter((e) => e.type === type)
      .map((e) => ({ key: e.key, name: e.name, count: counts.get(e.key) || 0 })),
  })).filter((g) => g.items.length);
}

/**
 * Label yang cocok dengan "#kata": yang diawali kata itu dulu, lalu yang memuatnya. Nama lain
 * pemeran ikut dicocokkan; `alias` diisi bila hanya nama lain itu yang cocok.
 */
export function matchLabels(index, query, selected = []) {
  const term = normalize(query).trim().replace(/^#+/, '').trim();
  // #uncategorized hanya muncul bila namanya yang sedang diketik.
  const other = (e) =>
    e.norm.includes(term)
      ? undefined
      : e.others.find((o) => o.norm.startsWith(term)) ||
        e.others.find((o) => o.norm.includes(term));
  const fits = (e) =>
    e.key.startsWith('n') ? e.norm.startsWith(term) : e.norm.includes(term) || !!other(e);
  const rank = (e) => {
    if (e.key.startsWith('n')) return 2;
    return (other(e) || e).norm.startsWith(term) ? 0 : 1;
  };
  return [...index.entries.values()]
    .filter((e) => index.counts.get(e.key) && !selected.includes(e.key) && fits(e))
    .sort((a, b) => rank(a) - rank(b) || a.order - b.order)
    .map((e) => ({
      key: e.key,
      name: e.name,
      type: e.type,
      group: GROUP_TITLES[e.type],
      alias: other(e)?.name,
      count: index.counts.get(e.key),
    }));
}

/** Nama pilihan untuk chip di dalam kotak cari. */
export function selectedName(index, key) {
  if (key.startsWith('n')) return `Tanpa ${(GROUP_TITLES[key.slice(1)] || '').toLowerCase()}`;
  const e = index.entries.get(key);
  return e ? labelText(e.type, e.name) : `#${key.slice(1)}`;
}

/** Daftar putar dari hasil: urutan grid, playlist dibentangkan menjadi semua part-nya. */
export const playItems = (db, series, results) =>
  playList(
    db,
    series,
    results.map((u) => u.first)
  );
