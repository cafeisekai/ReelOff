// Logika Disukai, Koleksi, dan halaman kreator. Fungsi murni, diuji dengan Node
// (tools/uji/pustaka.mjs).

/** Item pengganti dari catatan: cukup untuk digambar, tidak untuk diputar. */
export function placeholderItem(r) {
  const gif = /\.gif$/i.test(r.filename || '');
  return {
    id: r.key,
    source: r.source,
    kind: r.kind,
    type: gif ? 'gif' : r.kind === 'image' ? 'image' : 'video',
    filename: r.filename || 'Tanpa nama',
    channelName: r.channelName,
    posterUri: r.thumb,
    thumbUri: r.thumb,
    width: r.width,
    height: r.height,
    labels: [],
    creators: [],
  };
}

const isLocal = (key) => String(key).startsWith('local-');

/**
 * Daftar server dianggap lengkap hanya bila sudah pernah tersinkron dan sinkron terakhir
 * berhasil. Daftar kosong di awal atau sinkron yang gagal bukan bukti media sudah dihapus.
 */
export const cloudReady = ({ db, loading, error }) => !!db && db.rev > 0 && !loading && !error;
export const localReady = ({ status, loading }) => status === 'ready' && !loading;

/**
 * Catatan menjadi { key, record, item, status }. status: 'ok' (bisa diputar),
 * 'pending' (sumbernya belum siap), 'missing' (sudah tidak ada). `ready` = { cloud, local }.
 */
export function resolveRecords(records, resolve, ready) {
  return records.map((record) => {
    const item = resolve(record.key);
    if (item) return { key: record.key, record, item, status: 'ok' };
    const done = isLocal(record.key) ? ready.local : ready.cloud;
    return {
      key: record.key,
      record,
      item: placeholderItem(record),
      status: done ? 'missing' : 'pending',
    };
  });
}

export const playable = (entries) => entries.filter((e) => e.status === 'ok').map((e) => e.item);

export const missingKeys = (entries) =>
  new Set(entries.filter((e) => e.status === 'missing').map((e) => e.key));

/** Set baru dengan `id` ditambah atau dibuang. */
export function toggled(set, id) {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

/**
 * Media satu kreator (id null = media tanpa kreator), terbaru di depan. Daftar putar dihitung
 * satu dan diwakili part pertamanya; cocok bila salah satu part cocok.
 */
export function creatorMedia(db, series, hidden, id) {
  const actorsOf = (m) => (m.labels || []).filter((l) => db.labels[l]?.type === 'actor');
  return pick(db, series, hidden, (all) =>
    id == null
      ? all.every((p) => actorsOf(p).length === 0)
      : all.some((p) => actorsOf(p).includes(id))
  );
}

/** Media satu pemeran: aturan yang sama dengan halaman kreator. */
export function personMedia(db, series, hidden, id) {
  return pick(db, series, hidden, (all) => all.some((p) => (p.labels || []).includes(id)));
}

/**
 * Pemeran yang tampil di `media` (baris dari creatorMedia): [{ label, count }], yang paling sering di
 * depan. Daftar putar dihitung satu, sama dengan jumlah media di halamannya.
 */
export function castOf(db, series, media) {
  const count = new Map();
  for (const m of media) {
    const parts = (m.part_no != null && series.get(m.series_id)) || [m];
    for (const id of new Set(parts.flatMap((p) => p.labels || []))) {
      if (db.labels[id]?.type === 'character') count.set(id, (count.get(id) || 0) + 1);
    }
  }
  return [...count]
    .map(([id, n]) => ({ label: db.labels[id], count: n }))
    .sort((a, b) => b.count - a.count || a.label.name.localeCompare(b.label.name));
}

function pick(db, series, hidden, match) {
  const out = [];
  for (const m of Object.values(db.media)) {
    if (hidden.has(m.id)) continue;
    const parts = m.part_no != null ? series.get(m.series_id) : null;
    if (parts && parts[0].id !== m.id) continue;
    if (match(parts || [m])) out.push(m);
  }
  return out.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
}

/** tab: 'all' | 'video' | 'image' (GIF dihitung gambar). */
export const byKind = (list, tab) =>
  tab === 'all' ? list : list.filter((m) => (tab === 'video') === (m.kind === 'video'));

export function shuffled(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
