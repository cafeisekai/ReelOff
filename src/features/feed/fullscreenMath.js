// Hitungan layar penuh. Fungsi murni, diuji di tools/uji/layar-penuh.mjs.

/** Kecepatan yang bisa dipilih sambil menahan layar, dari kiri ke kanan. */
export const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4];
export const NORMAL = 1;
const SLOW = 0.5; // awal saat menahan sisi kiri
const STEP = 36; // geser sejauh ini (dp) = satu kecepatan
const SECONDS_PER_CM = 10;
const DP_PER_CM = 63; // ukuran baku Android (160 dp per inci)

export const speedLabel = (speed) => `${String(speed).replace('.', ',')}x`;

/** Kecepatan awal: sisi kanan mempercepat (`fast` dari Pengaturan), sisi kiri memperlambat. */
export const holdStart = (x, width, fast) => SPEEDS.indexOf(x < width / 2 ? SLOW : fast);

/** Kecepatan setelah jari digeser `dx` dp dari titik awal. */
export const holdMove = (start, dx) =>
  Math.max(0, Math.min(SPEEDS.length - 1, start + Math.round(dx / STEP)));

/** Lebar 1 cm di layar ini; ukuran dari HP yang tidak masuk akal diganti ukuran baku. */
export const cmWidth = (reported) => (reported > 40 && reported < 95 ? reported : DP_PER_CM);

/** Posisi (detik) setelah geseran `dx` dp: 10 detik per cm. */
export function swipeTarget(from, dx, cm, duration) {
  const at = from + (dx / cm) * SECONDS_PER_CM;
  return Math.max(0, Math.min(at, Math.max(0, duration - 0.1)));
}

/** Letak video di daftar putar dan tetangganya (undefined bila tidak ada). */
export function neighbours(parts, id) {
  const index = parts.findIndex((p) => p.id === id);
  if (index < 0) return { index, prev: undefined, next: undefined };
  return { index, prev: parts[index - 1], next: parts[index + 1] };
}
