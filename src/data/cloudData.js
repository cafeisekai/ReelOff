// Daftar media dari D1 (lewat Worker). Fungsi murni, diuji dengan Node
// (tools/uji/data.mjs).

export const AVATAR_BASE = 'https://api.cafeisekai.stream/v1/avatar';
export const PHOTO_BASE = 'https://api.cafeisekai.stream/v1/photo';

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

/** Label media sebagai objek; id yang belum dikenal dilewati. */
export const labelsOf = (db, m) =>
  (m.labels || [])
    .map((id) => db.labels[id])
    .filter(Boolean)
    .map(({ id, type, name }) => ({ id, type, name }));

const photoUrl = (id, size) => `${PHOTO_BASE}/${encodeURIComponent(id)}/${size}`;
const listOf = (v) => (Array.isArray(v) ? v : []);
const photosOf = (label) => listOf(label.person?.photos).filter((p) => p?.id);

/**
 * Label kreator (atau pemeran) menjadi { id, name, avatarUrl }. Tanpa foto kecil khusus, foto
 * utamanya yang dipakai.
 */
export function toCreator(label) {
  const main = photosOf(label)[0];
  return {
    id: label.id,
    name: label.name,
    avatarUrl: label.avatar
      ? `${AVATAR_BASE}/${label.id}/${label.avatar}`
      : main
        ? photoUrl(main.id, 'kecil')
        : null,
  };
}

/** Nama lain (alias) sebuah label; hanya Pemeran dan Kreator yang memilikinya. */
export const aliasOf = (label) =>
  listOf(label?.person?.alias).filter((x) => typeof x === 'string' && x);

/**
 * Label Pemeran atau Kreator menjadi { id, name, avatarUrl, bio, alias, photos }. Server lama
 * tidak mengirim `person`, jadi semua isinya boleh tidak ada. Foto pertama = foto utama. Alamat
 * foto tidak pernah berganti isi, jadi aman disimpan di cache.
 */
export function toPerson(label) {
  return {
    ...toCreator(label),
    bio: typeof label.person?.bio === 'string' ? label.person.bio.trim() : '',
    alias: aliasOf(label),
    photos: photosOf(label).map((p) => ({
      id: p.id,
      width: p.w || undefined,
      height: p.h || undefined,
      size: p.size || undefined,
      small: photoUrl(p.id, 'kecil'),
      medium: photoUrl(p.id, 'sedang'),
      original: photoUrl(p.id, 'asli'),
    })),
  };
}

/** Kreator media, urut abjad. */
export const creatorsOf = (db, m) =>
  (m.labels || [])
    .map((id) => db.labels[id])
    .filter((l) => l?.type === 'actor')
    .sort(byName)
    .map(toCreator);

const albums = new WeakMap(); // daftar part -> album atau bukan

/** Playlist yang semua isinya gambar diam tampil sebagai satu album yang digeser ke samping. */
export function isAlbum(parts) {
  if (!parts || parts.length < 2) return false;
  if (!albums.has(parts))
    albums.set(
      parts,
      parts.every((m) => mediaType(m) === 'image')
    );
  return albums.get(parts);
}

/** Part yang diputar satu per satu: album cukup diwakili gambar pertamanya. */
export const playedParts = (parts) => (isAlbum(parts) ? parts.slice(0, 1) : parts);

/**
 * Satu baris media menjadi item feed. Baris pertama sebuah album menjadi albumnya; gambar album
 * yang lain (misalnya disukai sebelum menjadi album) tetap gambar tunggal.
 */
export function toFeedItem(db, m, series) {
  const parts = m.part_no != null ? series?.get(m.series_id) : undefined;
  if (!isAlbum(parts)) return toItem(db, m, parts);
  const single = (p) => ({ ...toItem(db, p, parts), partStrong: false, partTotal: undefined });
  if (parts[0].id !== m.id) return single(m);
  const images = parts.map(single);
  const labels = new Map(images.flatMap((im) => im.labels.map((l) => [l.id, l])));
  const creators = new Map(images.flatMap((im) => im.creators.map((x) => [x.id, x])));
  return {
    ...images[0],
    labels: [...labels.values()],
    creators: [...creators.values()].sort(byName),
    images,
  };
}

function toItem(db, m, parts) {
  const stem = m.file.replace(/\.[^.]+$/, '');
  const poster = urlOf(db.base, m.item, `${stem}_p.webp`);
  const file = urlOf(db.base, m.item, m.file);
  const still = m.kind === 'image' && !m.animated;
  const part = m.series_id && m.part_no != null;
  return {
    id: m.id,
    source: 'cloud',
    kind: m.kind,
    type: mediaType(m),
    // Gambar diam: feed memuat pratinjau 1600 px, tombol HD memuat file aslinya.
    uri: still ? poster : file,
    originalUri: still ? file : undefined,
    posterUri: poster,
    thumbUri: urlOf(db.base, m.item, `${stem}_t.webp`),
    filename: m.name,
    caption: '',
    dim: m.dim,
    labels: labelsOf(db, m),
    creators: creatorsOf(db, m),
    channelName: db.folders[m.folder_id]?.name || m.dim,
    width: m.width || undefined,
    height: m.height || undefined,
    size: m.size || undefined,
    duration: m.duration_ms ? m.duration_ms / 1000 : undefined,
    timestamp: m.created_at ? m.created_at * 1000 : undefined,
    partBase: part ? m.series_id : undefined,
    partNo: part ? m.part_no : undefined,
    partStrong: !!part,
    partTotal: part ? parts?.length : undefined,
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

/** Memindahkan `id` ke depan bila ada di daftar. */
export const putFirst = (ids, id) =>
  ids.includes(id) ? [id, ...ids.filter((x) => x !== id)] : ids;

// Di layar: character = "Pemeran", actor = "Kreator".
export const LABEL_TYPES = ['country', 'character', 'actor', 'tag'];
export const MEDIA_TYPES = ['video', 'gif', 'image'];

/** 'gif' mencakup GIF dan WebP bergerak. */
export const mediaType = (m) =>
  m.animated || /\.gif$/i.test(m.file) ? 'gif' : m.kind === 'video' ? 'video' : 'image';
export const DIMS = ['2D', '3D', 'Real'];

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

/** Daftar putar dari baris media: playlist dibentangkan menjadi semua part-nya, album tidak. */
export function playList(db, series, results) {
  return results
    .flatMap((m) => playedParts((m.part_no != null && series.get(m.series_id)) || [m]))
    .map((m) => toFeedItem(db, m, series));
}
