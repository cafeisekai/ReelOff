// Aturan pembaruan sebagai fungsi murni (tanpa React Native), diuji dengan Node.

export const LATEST_URL =
  'https://github.com/cafeisekai/ReelOff/releases/latest/download/latest.json';
const RELEASES = 'https://github.com/cafeisekai/ReelOff/releases/';
export const CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
export const SNOOZE_MS = 24 * 60 * 60 * 1000;

/**
 * Hanya berkas APK di rilis repo ini. Dicocokkan huruf demi huruf (huruf besar pada host,
 * "@", "%", "?", "\" dan sejenisnya ditolak), dan "." / ".." tidak boleh jadi nama folder.
 */
export function isAllowedApkUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(RELEASES)) return false;
  const rest = url.slice(RELEASES.length);
  if (!/^download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/.test(rest)) return false;
  return !rest.split('/').some((part) => part === '.' || part === '..');
}

const positiveInt = (n) => Number.isSafeInteger(n) && n > 0;

/** Isi latest.json yang sudah diperiksa, atau null bila ada yang tidak beres. */
export function parseLatest(data) {
  if (!data || typeof data !== 'object') return null;
  const { version, versionCode, apk, size, sha256, notes } = data;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(-[A-Za-z0-9.]+)?$/.test(version)) return null;
  if (!positiveInt(versionCode) || !positiveInt(size) || !isAllowedApkUrl(apk)) return null;
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
  return {
    version,
    versionCode,
    apk,
    size,
    sha256: sha256.toLowerCase(),
    notes: Array.isArray(notes) ? notes.filter((n) => typeof n === 'string' && n.trim()) : [],
  };
}

export const isNewer = (latest, currentCode) => latest.versionCode > currentCode;

/** Cek otomatis: paling sering sekali per 12 jam. Jam HP yang dimundurkan tidak mengunci. */
export const shouldCheck = (lastChecked, now = Date.now()) =>
  !(lastChecked > 0) || now - lastChecked >= CHECK_EVERY_MS || lastChecked > now;

export const snooze = (versionCode, now = Date.now()) => ({ versionCode, until: now + SNOOZE_MS });

/** "Nanti" berlaku 24 jam, hanya untuk versi itu. */
export const isSnoozed = (saved, versionCode, now = Date.now()) =>
  !!saved &&
  saved.versionCode === versionCode &&
  saved.until > now &&
  saved.until - now <= SNOOZE_MS;

/**
 * Saat aplikasi dibuka: tampilkan "Yang baru" hanya bila versi yang tersimpan lebih lama.
 * Pemasangan pertama (tidak ada yang tersimpan) tidak menampilkannya.
 */
export function justUpdated(seen, currentCode) {
  const before = Number(seen);
  return before > 0 && currentCode > before;
}

const MB = 1024 * 1024;

export function formatSize(bytes) {
  if (!(bytes >= 0)) return '–';
  if (bytes >= 1024 * MB) return `${(bytes / 1024 / MB).toFixed(2).replace('.', ',')} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 100 * MB ? 0 : 1).replace('.', ',')} MB`;
  return bytes > 0 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : '0 MB';
}

const MESSAGES = {
  SHA256: 'Berkas pembaruan rusak. Coba unduh lagi.',
  PACKAGE: 'Berkas itu bukan ReelOFF, jadi tidak dipasang.',
  VERSION: 'Versi di berkas tidak cocok, jadi tidak dipasang.',
  SIGNATURE: 'Berkas itu tidak berasal dari pembuat ReelOFF, jadi tidak dipasang.',
  UNREADABLE: 'Berkas pembaruan tidak bisa dibaca. Coba unduh lagi.',
  CANCELLED: 'Pemasangan dibatalkan atau dihentikan Play Protect.',
  BLOCKED: 'Pemasangan dicegah oleh HP, biasanya oleh Play Protect.',
  STORAGE: 'Ruang penyimpanan HP kurang. Kosongkan dulu, lalu pasang lagi.',
  FAILED: 'Pembaruan gagal dipasang.',
  DOWNLOAD: 'Unduhan terputus. Yang sudah terunduh tidak diulang.',
  MISSING: 'Berkas pembaruan sudah tidak ada. Unduh lagi.',
  NO_INSTALLER: 'Pemasang sistem tidak bisa dibuka.',
};

export const errorMessage = (code) => MESSAGES[code] || MESSAGES.FAILED;
