// Encrypted configuration backup ("cadangan"): everything that makes up the user's
// setup (Discord/PikPak sources and tokens, collections, display settings) in one
// .reeloff file.
//
// File layout:  "RLOFF1" | salt (16) | iv (12) | AES-256-GCM(ciphertext + tag)
// The key is SHA-256(app secret + the file's salt), so every file has its own key, the
// IV is random per file, and GCM rejects a file that was altered. The file is
// meaningless to anything but ReelOFF.
//
// Honest limit: the app secret ships inside the app (and this repository is public), so
// this keeps the file unreadable to people and tools that do not know the scheme, but it
// is not protection against someone who reads the source. Keep the file somewhere private.
//
// The crypto functions take their primitives as `deps` ({ sha256, randomBytes }) so they
// can be tested with Node; `backupDeps` below wires in expo-crypto.

import { gcm } from '@noble/ciphers/aes.js';

const MAGIC = [0x52, 0x4c, 0x4f, 0x46, 0x46, 0x31]; // "RLOFF1"
const SALT_LEN = 16;
const IV_LEN = 12;
const APP_SECRET = 'ReelOFF/backup/v1/7f3a9c1e-5b2d-4e8a-9a60-d1c4b87e2f35';

export const BACKUP_EXTENSION = 'reeloff';

// Storage keys that belong in a backup. These mirror the constants in the hooks
// (useDiscordFeed, usePikpakFeed, useVideos, collections); restoring only ever writes
// keys from these lists, whatever the file contains.
export const ASYNC_KEYS = [
  '@offreel_discord_config',
  '@offreel_discord_hidden',
  '@offreel_pikpak_config',
  '@offreel_pikpak_hidden',
  '@reeloff_cloud_hidden',
  '@reeloff_collections_v1',
  '@offreel_app_mode',
  '@offreel_default_fit',
  '@offreel_playback_speed',
];
export const SECURE_KEYS = [
  'offreel_discord_bot_token',
  'offreel_pikpak_cred',
  'offreel_pikpak_device',
  'offreel_pikpak_access',
  'offreel_pikpak_refresh',
  'offreel_pikpak_uid',
];

export class BackupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BackupError';
    this.code = code; // 'not-reeloff' | 'corrupt' | 'newer'
  }
}

// ---- UTF-8 (Hermes has no TextDecoder everywhere, so do it by hand) -----------------
export function utf8Encode(text) {
  const bytes = [];
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      bytes.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 63),
        0x80 | ((c >> 6) & 63),
        0x80 | (c & 63)
      );
  }
  return Uint8Array.from(bytes);
}

export function utf8Decode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let c;
    if (b < 0x80) c = b;
    else if (b < 0xe0) c = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b < 0xf0) c = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else
      c =
        ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    out += String.fromCodePoint(c);
  }
  return out;
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const keyFor = async (salt, deps) => deps.sha256(concat(utf8Encode(APP_SECRET), salt));

export async function encryptBackup(payload, deps) {
  const salt = await deps.randomBytes(SALT_LEN);
  const iv = await deps.randomBytes(IV_LEN);
  const key = await keyFor(salt, deps);
  const header = Uint8Array.from(MAGIC);
  const sealed = gcm(key, iv, header).encrypt(utf8Encode(JSON.stringify(payload)));
  return concat(header, salt, iv, sealed);
}

export async function decryptBackup(bytes, deps) {
  const head = MAGIC.length;
  const isOurs =
    bytes.length > head + SALT_LEN + IV_LEN + 16 && MAGIC.every((b, i) => bytes[i] === b);
  if (!isOurs) throw new BackupError('not-reeloff', 'Ini bukan file cadangan ReelOFF.');
  const header = bytes.slice(0, head);
  const salt = bytes.slice(head, head + SALT_LEN);
  const iv = bytes.slice(head + SALT_LEN, head + SALT_LEN + IV_LEN);
  const sealed = bytes.slice(head + SALT_LEN + IV_LEN);
  let text;
  try {
    text = utf8Decode(gcm(await keyFor(salt, deps), iv, header).decrypt(sealed));
  } catch (_) {
    throw new BackupError('corrupt', 'File cadangan rusak atau sudah diubah.');
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch (_) {
    throw new BackupError('corrupt', 'Isi file cadangan tidak terbaca.');
  }
  if (!payload || payload.app !== 'ReelOFF') {
    throw new BackupError('not-reeloff', 'Ini bukan file cadangan ReelOFF.');
  }
  if (payload.v > 1) {
    throw new BackupError(
      'newer',
      'Cadangan ini dibuat oleh ReelOFF versi lebih baru. Perbarui aplikasi dulu.'
    );
  }
  return payload;
}

/** Builds the payload from a storage object: { getAsync(key), getSecure(key) }. */
export async function collectBackup(storage, now = new Date()) {
  const asyncData = {};
  const secure = {};
  for (const key of ASYNC_KEYS) {
    const value = await storage.getAsync(key);
    if (typeof value === 'string') asyncData[key] = value;
  }
  for (const key of SECURE_KEYS) {
    const value = await storage.getSecure(key);
    if (typeof value === 'string' && value) secure[key] = value;
  }
  return { v: 1, app: 'ReelOFF', createdAt: now.toISOString(), async: asyncData, secure };
}

/** Writes a payload back; only known keys with string values are accepted. Returns the count. */
export async function applyBackup(payload, storage) {
  let count = 0;
  for (const key of ASYNC_KEYS) {
    const value = payload.async?.[key];
    if (typeof value !== 'string') continue;
    await storage.setAsync(key, value);
    count++;
  }
  for (const key of SECURE_KEYS) {
    const value = payload.secure?.[key];
    if (typeof value !== 'string') continue;
    await storage.setSecure(key, value);
    count++;
  }
  return count;
}

export function backupFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
  return `ReelOFF-cadangan-${stamp}.${BACKUP_EXTENSION}`;
}
