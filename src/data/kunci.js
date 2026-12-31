// Kunci koleksi (kunci penonton) sebagai fungsi murni, diuji dengan Node (tools/uji/kunci.mjs).
// Kontrak servernya ada di Project: claude/kontrak-kunci-penonton.md.

export const MAX_KEY = 100;

/**
 * Kunci yang diketik atau ditempel, siap dikirim. Huruf kecil dan tanda hubung dirapikan server; di
 * sini hanya dibuang yang tidak boleh ada di header (spasi, baris baru, huruf di luar ASCII).
 */
export const cleanKey = (text) =>
  String(text ?? '')
    .replace(/[^\x21-\x7e]/g, '')
    .slice(0, MAX_KEY);

/** 401 dari server kita: 'missing' (tanpa kunci) atau 'invalid' (salah atau dicabut); selain itu null. */
export const lockReason = (status, body) =>
  status === 401 && ['missing', 'invalid'].includes(body?.reason) ? body.reason : null;

export const LOCK_TEXT = {
  missing: {
    title: 'Koleksi terkunci',
    text: 'Isi kunci dari pemilik koleksi untuk membukanya. Tab Lokal tetap bisa dipakai tanpa kunci.',
    action: 'Isi kunci',
    toast: 'Kunci koleksi belum diisi',
  },
  invalid: {
    title: 'Kunci tidak berlaku',
    text: 'Kuncinya salah atau sudah dicabut. Suka, riwayat, koleksi, dan unduhanmu tetap tersimpan, dan tampil lagi setelah kunci yang benar diisi.',
    action: 'Ganti kunci',
    toast: 'Kunci koleksi salah atau sudah dicabut',
  },
};

/** Jawaban untuk pemakai bila kunci tidak jadi disimpan. */
export const CHECK_TEXT = {
  invalid: 'Kunci ini salah atau sudah dicabut.',
  unsupported: 'Server belum memakai kunci, jadi belum ada yang perlu diisi.',
  unreachable: 'Belum bisa mengecek kunci. Periksa internet, lalu coba lagi.',
};

const isLocal = (record) => String(record.key).startsWith('local-');

/**
 * Catatan (Disukai, koleksi, riwayat) yang boleh tampil. Selama koleksi terkunci, media dari server
 * hanya disembunyikan; catatannya tetap ada. `closed` = banyaknya yang disembunyikan.
 */
export function openRecords(records, locked) {
  const shown = locked ? records.filter(isLocal) : records;
  return { shown, closed: records.length - shown.length };
}
