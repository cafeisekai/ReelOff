// Bentuk item yang dipakai semua layar, dan hal-hal kecil yang dibaca darinya. Fungsi murni.
//
// Item = {
//   id, source: 'cloud' | 'local', kind: 'video' | 'image', type: 'video' | 'gif' | 'image',
//   uri, originalUri?, posterUri, thumbUri, filename, channelName (nama folder),
//   width?, height?, size?, duration? (detik, lokal), timestamp? (md),
//   dim?, labels: [{ id, type, name }], creators: [{ id, name, avatarUrl }],
//   partBase?, partNo?, partStrong?, partTotal?,  // bagian dari daftar putar
//   images?: [Item],  // album: playlist yang semua isinya gambar diam
//   folderPath? (lokal)
// }

import { labelText } from './negara.js';
import { parsePart } from './playlist.js';

/** Nama tanpa ekstensi dan tanpa nomor part. */
export function displayName(item) {
  const name = String(item?.filename || '');
  const bare = name.replace(/\.[a-z0-9]{2,5}$/i, '').trim() || name;
  if (item?.partNo == null) return bare;
  return parsePart(name)?.title || bare;
}

/** Jumlah isi daftar putar (0 bila bukan daftar putar). */
export const playlistCount = (item) =>
  item?.partStrong && item.partTotal > 1 ? item.partTotal : 0;

/** Jumlah gambar album (0 bila bukan album). */
export const albumCount = (item) => (item?.images?.length > 1 ? item.images.length : 0);

/** Jenis untuk KindIcon: seperti `type`, ditambah 'album'. */
export const kindOf = (item) => (albumCount(item) ? 'album' : item.type);

const ORDER = ['country', 'character', 'tag'];

/**
 * Tagar di feed: jenis, negara, pemeran, tag. `text` sudah lengkap dengan # atau bendera.
 * `filter` langsung dipakai untuk open('search', filter); pemeran memakai `person` (id label)
 * untuk open('person', { id }). Kreator tidak ditulis (diwakili foto). Media lokal: nama foldernya.
 */
export function hashtagsOf(item) {
  if (item.source === 'local') {
    return item.channelName
      ? [
          {
            key: 'folder',
            text: `#${item.channelName}`,
            name: item.channelName,
            folder: item.folderPath,
          },
        ]
      : [];
  }
  const out = item.dim ? [{ key: 'dim', text: `#${item.dim}`, filter: { dim: item.dim } }] : [];
  for (const type of ORDER) {
    (item.labels || [])
      .filter((l) => l.type === type)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .forEach((l) =>
        out.push({
          key: `l${l.id}`,
          text: labelText(l.type, l.name),
          ...(type === 'character' ? { person: l.id } : { filter: { labelId: l.id } }),
        })
      );
  }
  return out;
}

const MONTHS = 'Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' ');

/** "2 Okt", atau "2 Okt 2025" bila bukan tahun ini. */
export function shortDate(ms, now = Date.now()) {
  if (!ms) return '';
  const d = new Date(ms);
  const year = d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

/** 00:18, 12:05, 1:02:03 */
export function clock(seconds) {
  const t = Math.max(0, Math.floor(seconds || 0));
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(t / 3600);
  return h
    ? `${h}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`
    : `${p(Math.floor(t / 60))}:${p(t % 60)}`;
}
