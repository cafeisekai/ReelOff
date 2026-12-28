// Posisi video yang dititipkan saat pemutarnya berganti: keluar dari layar penuh di part lain
// membuka part itu di feed, dan pemutar barunya melanjutkan dari sini.
let left = null;

export const handOver = (id, time) => {
  left = { id, time };
};

export function takeOver(id) {
  if (left?.id !== id) return 0;
  const { time } = left;
  left = null;
  return time;
}
