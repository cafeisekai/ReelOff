// Semua setelan: kunci penyimpanan, nilai bawaan, dan cara membacanya. Fungsi murni, diuji
// dengan Node. Di layar dipakai lewat usePrefs() (PrefsProvider.js).
//
// `backup: false` = tidak ikut file cadangan.

const oneOf =
  (...allowed) =>
  (raw) =>
    allowed.find((v) => String(v) === raw);
const bool = (raw) => (raw === '1' ? true : raw === '0' ? false : undefined);
const paths = (raw) => {
  const list = JSON.parse(raw);
  return Array.isArray(list) ? list.filter((p) => typeof p === 'string' && p) : undefined;
};

export const PREFS = {
  fit: { key: '@offreel_default_fit', init: 'contain', read: oneOf('contain', 'cover') },
  speed: { key: '@offreel_playback_speed', init: 1.5, read: oneOf(1.5, 2) },
  theme: { key: '@reeloff_theme', init: 'auto', read: oneOf('auto', 'light', 'dark') },
  // null = folder unduhan ReelOFF.
  localFolders: { key: '@reeloff_local_folders', init: null, read: paths },
  dataSaver: { key: '@reeloff_data_saver', init: false, read: bool },
  // Semua jaringan dipakai sebisanya; mematikan dan dimatikan oleh hemat data.
  turbo: { key: '@reeloff_turbo', init: false, read: bool },
  cacheLimitMb: { key: '@reeloff_cache_limit_mb', init: 1024, read: oneOf(512, 1024, 2048) },
  recents: { key: '@reeloff_recents', init: 'blur', read: oneOf('show', 'blur', 'blank') },
  viewLiked: { key: '@reeloff_view_liked', init: 'grid', read: oneOf('grid', 'list') },
  viewCollections: { key: '@reeloff_view_collections', init: 'grid', read: oneOf('grid', 'list') },
  viewCollection: { key: '@reeloff_view_collection', init: 'grid', read: oneOf('grid', 'list') },
  viewCreator: { key: '@reeloff_view_creator', init: 'grid', read: oneOf('grid', 'list') },
  viewLocal: { key: '@reeloff_view_local', init: 'grid', read: oneOf('grid', 'list') },
  viewSearch: { key: '@reeloff_view_search', init: 'grid', read: oneOf('grid', 'list') },
  viewHistory: { key: '@reeloff_view_history', init: 'grid', read: oneOf('grid', 'list') },
  history: { key: '@reeloff_history_on', init: true, read: bool, backup: false },
};

export const defaultPrefs = () =>
  Object.fromEntries(Object.entries(PREFS).map(([name, p]) => [name, p.init]));

/** Nilai dari penyimpanan; yang kosong atau rusak kembali ke bawaan. */
export function readPref(name, raw) {
  const p = PREFS[name];
  if (typeof raw !== 'string') return p.init;
  try {
    return p.read(raw) ?? p.init;
  } catch (_) {
    return p.init;
  }
}

/** Teks yang disimpan; null berarti hapus kuncinya (kembali ke bawaan). */
export function writePref(value) {
  if (value == null) return null;
  if (typeof value === 'boolean') return value ? '1' : '0';
  return Array.isArray(value) ? JSON.stringify(value) : String(value);
}

export const BACKUP_PREF_KEYS = Object.values(PREFS)
  .filter((p) => p.backup !== false)
  .map((p) => p.key);
