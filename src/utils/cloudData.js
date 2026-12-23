// Daftar media dari D1 (lewat Worker). Fungsi murni, diuji dengan Node
// (scripts/test-cloud.mjs).

export const emptyDb = () => ({
  v: 1,
  rev: 0,
  id: '',
  base: '',
  media: {},
  folders: {},
  labels: {},
});

const TABLE = { media: 'media', folder: 'folders', label: 'labels' };

/** Menerapkan satu halaman balasan /v1/sync. Mengubah `db` di tempat. */
export function applyPage(db, page) {
  db.base = page.base || db.base;
  for (const it of page.items) {
    if (it.t === 'deleted') delete db[TABLE[it.kind]]?.[it.id];
    else if (TABLE[it.t]) db[TABLE[it.t]][it.id] = it;
  }
  db.rev = page.next.rev;
  db.id = page.next.id;
  return db;
}

/**
 * Mengambil semua perubahan sejak kursor terakhir. `fetchPage(rev, id)` memanggil Worker.
 * Kembalikan { db, requests, changed }. `db` yang diberikan tidak diubah, jadi kegagalan di
 * tengah jalan tidak meninggalkan daftar setengah jadi.
 */
export async function syncDb(previous, fetchPage) {
  let db = {
    ...previous,
    media: { ...previous.media },
    folders: { ...previous.folders },
    labels: { ...previous.labels },
  };
  let requests = 0;
  let changed = 0;
  for (;;) {
    const page = await fetchPage(db.rev, db.id);
    requests += 1;
    // Database di server dibuat ulang: nomor revisinya mundur, jadi mulai dari nol.
    if (page.head < db.rev) {
      db = emptyDb();
      changed += 1;
      continue;
    }
    changed += page.items.length;
    applyPage(db, page);
    if (!page.more) return { db, requests, changed };
  }
}

const urlOf = (base, item, file) =>
  `${base}/${encodeURIComponent(item)}/${encodeURIComponent(file)}`;

/** Satu baris media menjadi item feed (bentuk yang sama dengan sumber lama). */
export function toFeedItem(db, m, series) {
  const stem = m.file.replace(/\.[^.]+$/, '');
  const poster = urlOf(db.base, m.item, `${stem}_p.webp`);
  const file = urlOf(db.base, m.item, m.file);
  const still = m.kind === 'image' && !m.animated;
  const part = m.series_id && m.part_no != null;
  return {
    id: m.id,
    source: 'cloud',
    kind: m.kind,
    // Gambar diam: feed memuat pratinjau 1600 px, tombol HD memuat file aslinya.
    uri: still ? poster : file,
    originalUri: still ? file : undefined,
    posterUri: poster,
    thumbUri: urlOf(db.base, m.item, `${stem}_t.webp`),
    filename: m.name,
    caption: '',
    dim: m.dim,
    channelName: db.folders[m.folder_id]?.name || m.dim,
    width: m.width || undefined,
    height: m.height || undefined,
    size: m.size || undefined,
    timestamp: m.created_at ? m.created_at * 1000 : undefined,
    partBase: part ? m.series_id : undefined,
    partNo: part ? m.part_no : undefined,
    partStrong: !!part,
    partTotal: part ? series?.get(m.series_id)?.length : undefined,
  };
}

/** series_id -> daftar media berurutan nomor part. */
export function seriesOf(db, hidden = new Set()) {
  const out = new Map();
  for (const m of Object.values(db.media)) {
    if (!m.series_id || m.part_no == null || hidden.has(m.id)) continue;
    if (!out.has(m.series_id)) out.set(m.series_id, []);
    out.get(m.series_id).push(m);
  }
  for (const list of out.values()) list.sort((a, b) => a.part_no - b.part_no);
  return out;
}

/** Id media yang tampil di feed utama: playlist diwakili part pertamanya. */
export function feedIds(db, series, hidden = new Set()) {
  return Object.values(db.media)
    .filter((m) => !hidden.has(m.id))
    .filter((m) => !series.has(m.series_id) || series.get(m.series_id)[0].id === m.id)
    .map((m) => m.id);
}

/** Urutan acak yang stabil: yang lama tetap di tempatnya, yang baru diacak di belakang. */
export function mergeOrder(previous, ids, rand = Math.random) {
  const wanted = new Set(ids);
  const kept = previous.filter((id) => wanted.has(id));
  const have = new Set(kept);
  const added = ids.filter((id) => !have.has(id));
  for (let i = added.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [added[i], added[j]] = [added[j], added[i]];
  }
  return [...kept, ...added];
}
