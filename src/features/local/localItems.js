// Fungsi murni untuk sumber Lokal: folder dan bentuk item. Diuji di tools/uji/lokal.mjs.

const STORAGE = '/storage/emulated/0';

/** Path folder tanpa garis miring di ujung; /sdcard disamakan dengan penyimpanan internal. */
export function normalizeFolder(path) {
  const p = String(path || '')
    .replace(/\/{2,}/g, '/')
    .replace(/(.)\/+$/, '$1');
  return p.replace(/^\/sdcard(?=\/|$)/, STORAGE);
}

/** true bila `path` adalah `folder` atau ada di dalamnya ("/A/BC" bukan isi "/A/B"). */
export function isInside(path, folder) {
  const p = normalizeFolder(path).toLowerCase();
  const f = normalizeFolder(folder).toLowerCase();
  return !!f && (p === f || p.startsWith(f === '/' ? f : `${f}/`));
}

/** Daftar folder tanpa kembar, dan tanpa folder yang sudah tercakup folder lain. */
export function cleanFolders(list) {
  const all = (list || []).map(normalizeFolder).filter((p) => p.startsWith('/'));
  return all.filter(
    (p, i) => !all.some((o, j) => j !== i && isInside(p, o) && (!isInside(o, p) || j < i))
  );
}

/** Folder yang dibaca: pilihan pemakai, atau folder unduhan bila belum pernah diubah. */
export const effectiveFolders = (chosen, root) => cleanFolders(chosen ?? [root]);

export const baseName = (path) => normalizeFolder(path).split('/').pop() || '/';

/** Path yang enak dibaca. */
export function folderLabel(path) {
  const p = normalizeFolder(path);
  if (p === STORAGE) return 'Penyimpanan internal';
  if (p.startsWith(`${STORAGE}/`)) return `Internal/${p.slice(STORAGE.length + 1)}`;
  return p.replace(/^\/storage\/[^/]+/, 'Kartu SD');
}

export const isLocalId = (id) => String(id).startsWith('local-');

/** Baris queryMedia dari modul Android -> item (bentuk di src/data/items.js). */
export function rowToItem(row) {
  const mime = String(row.mime || '').toLowerCase();
  const kind = mime.startsWith('video/') ? 'video' : 'image';
  const gif = mime === 'image/gif' || /\.gif$/i.test(row.name || '');
  const folderPath = normalizeFolder(row.folder);
  return {
    id: `local-${row.id}`,
    source: 'local',
    kind,
    type: gif ? 'gif' : kind,
    uri: row.uri,
    posterUri: row.uri,
    thumbUri: row.uri,
    filename: row.name,
    caption: '',
    mime: mime || undefined,
    labels: [],
    creators: [],
    channelName: baseName(folderPath),
    folderPath,
    filePath: `${folderPath}/${row.name}`,
    width: row.width || undefined,
    height: row.height || undefined,
    size: row.size || undefined,
    duration: row.duration || undefined,
    timestamp: row.date || undefined,
  };
}

/** Isi satu folder (beserta subfolder), terbaru di depan. */
export const folderItems = (items, path) =>
  items
    .filter((it) => isInside(it.folderPath, path))
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

/** Id media lokal yang dirujuk koleksi. */
export const localIdsIn = (collections) => [
  ...new Set(collections.flatMap((c) => c.keys).filter(isLocalId)),
];

/** Penanda isi daftar: sama berarti tidak ada yang perlu digambar ulang. */
export const signature = (items) =>
  items.map((it) => `${it.id}:${it.filePath}:${it.size}:${it.timestamp}`).join('|');
