// Kapan video yang gagal dicoba lagi. Fungsi murni, diuji di tools/uji/pemulihan.mjs.

const WAITS = [1000, 2000, 4000, 8000, 15000, 15000];

/**
 * Jeda (ms) sebelum percobaan berikutnya, atau null bila percuma. `tries` = percobaan yang sudah
 * dilakukan sejak video terakhir berjalan; `message` = pesan dari pemutar.
 */
export function retryDelay(tries, message = '') {
  // Filenya memang tidak ada atau ditolak, bukan gangguan jaringan.
  if (/\b(401|403|404|410)\b/.test(message)) return tries < 1 ? WAITS[0] : null;
  // Dekoder HP: sekali coba lagi sudah cukup untuk tahu.
  if (/decod|renderer|codec/i.test(message)) return tries < 1 ? WAITS[0] : null;
  return WAITS[tries] ?? null;
}
