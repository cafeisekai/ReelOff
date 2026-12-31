/* global AbortController */
// Satu-satunya pintu ke Worker, dan satu-satunya tempat kunci koleksi dikirim. Foto dan video diambil
// langsung dari alamatnya, tanpa kunci.
import { cleanKey, lockReason } from './kunci.js';

export const API = 'https://api.cafeisekai.stream';
const TIMEOUT_MS = 30000;
const CHECK_TIMEOUT_MS = 15000;

/** Server menolak kuncinya. `locked` = 'missing' atau 'invalid'. */
export class LockedError extends Error {
  constructor(reason) {
    super('Koleksi terkunci');
    this.name = 'LockedError';
    this.locked = reason;
  }
}

/** { status, body } dari server; body null bila isinya bukan JSON. */
async function ask(path, key, timeout) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  try {
    const headers = { 'cache-control': 'no-cache' };
    const sent = cleanKey(key);
    if (sent) headers.authorization = `Bearer ${sent}`;
    const res = await fetch(`${API}${path}`, { headers, signal: stop.signal });
    const body = res.ok || res.status === 401 ? await res.json().catch(() => null) : null;
    return { status: res.status, body };
  } catch (e) {
    // Pesan asli tidak diteruskan: isinya di luar kendali kita, sedangkan header-nya membawa kunci.
    throw new Error(
      e?.name === 'AbortError' ? 'Server terlalu lama menjawab' : 'Tidak tersambung ke server'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSyncPage(rev, id, key) {
  const { status, body } = await ask(
    `/v1/sync?rev=${rev}&id=${encodeURIComponent(id)}`,
    key,
    TIMEOUT_MS
  );
  const reason = lockReason(status, body);
  if (reason) throw new LockedError(reason);
  if (status < 200 || status > 299 || !body) throw new Error(`Server menjawab ${status}`);
  return body;
}

/**
 * Menguji kunci: { result: 'ok', name }, atau result 'invalid', 'unsupported' (server versi lama),
 * 'unreachable' (internet atau server bermasalah, jadi kuncinya belum tentu salah).
 */
export async function checkKey(key) {
  try {
    const { status, body } = await ask('/v1/viewer', key, CHECK_TIMEOUT_MS);
    if (status === 200 && typeof body?.name === 'string')
      return { result: 'ok', name: body.name.trim() };
    if (lockReason(status, body)) return { result: 'invalid' };
    return { result: status === 404 ? 'unsupported' : 'unreachable' };
  } catch (_) {
    return { result: 'unreachable' };
  }
}
