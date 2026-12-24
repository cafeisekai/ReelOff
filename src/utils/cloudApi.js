/* global AbortController */
// Satu-satunya pintu ke Worker. APK Streaming hanya membaca, tanpa kunci.
export const API = 'https://api.cafeisekai.stream';
const TIMEOUT_MS = 30000;

export async function fetchSyncPage(rev, id) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API}/v1/sync?rev=${rev}&id=${encodeURIComponent(id)}`, {
      headers: { 'cache-control': 'no-cache' },
      signal: stop.signal,
    });
    if (!res.ok) throw new Error(`Server menjawab ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error('Server terlalu lama menjawab');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
