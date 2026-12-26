// Data tiruan untuk potret. Tidak ada nama media sungguhan di sini.
const label = (id, type, name, avatar = null, person = null) => ({
  t: 'label',
  id,
  type,
  name,
  avatar,
  person,
  rev: 1,
});
const photo = (id, w, h) => ({ id, w, h, size: 3_812_345, type: 'image/png' });
const PEOPLE = 'Citra Dewi Eka Fitri Gita Hana Intan'.split(' ');
export const labels = [
  label(1, 'country', 'Jepang'),
  label(2, 'country', 'Indonesia'),
  label(8, 'country', 'Inggris'),
  label(9, 'country', 'Narnia'),
  label(3, 'character', 'Pemeran A', 'cccccccccccccccc', {
    bio: 'Penari dan penyanyi panggung.\nSering tampil di festival musim panas.',
    alias: ['Lala', 'Lili'],
    photos: [photo('foto1', 2400, 3600), photo('foto2', 1200, 1200), photo('foto3', 3600, 2400)],
  }),
  ...PEOPLE.map((name, i) =>
    label(10 + i, 'character', name, i % 3 === 1 ? null : `dddddddddddddd${10 + i}`)
  ),
  label(4, 'character', 'Pemeran B'),
  label(5, 'actor', 'Studio Awan', 'aaaaaaaaaaaaaaaa'),
  label(6, 'actor', 'Kreator Senja', 'bbbbbbbbbbbbbbbb', {
    bio: 'Video pendek tentang kota dan laut.',
    alias: ['Senja Studio'],
    photos: [photo('foto4', 3600, 2400), photo('foto2', 1200, 1200)],
  }),
  label(7, 'actor', 'Tanpa Foto'),
  ...'Pantai Kota Hujan Malam Musik Tari Lucu Santai Hutan Gunung Kereta Kucing'
    .split(' ')
    .map((n, i) => label(20 + i, 'tag', n)),
];
let n = 0;
const media = (name, extra = {}) => {
  n += 1;
  const id = `m${String(n).padStart(3, '0')}`;
  const file = `${id}.${extra.kind === 'image' ? 'jpg' : 'mp4'}`;
  return {
    t: 'media',
    id,
    folder_id: 'f1',
    name,
    kind: 'video',
    dim: '2D',
    store: 'ia',
    item: 'tiruan',
    file,
    series_id: null,
    part_no: null,
    animated: 0,
    width: 1920,
    height: 1080,
    size: 42_000_000,
    labels: [1, 5, 20],
    created_at: 1_790_000_000 + n * 86_400,
    rev: 1,
    ...extra,
  };
};
export const items = [
  { t: 'folder', id: 'f1', name: 'Contoh', rev: 1 },
  ...labels,
  media('Video Mendatar.mp4', { labels: [1, 3, 5, 20, 21] }),
  media('Video Tegak.mp4', { width: 1080, height: 1920, labels: [2, 6], dim: '3D' }),
  media('Gambar Besar.jpg', { kind: 'image', width: 6000, height: 4000, labels: [1, 7] }),
  media('Tagar Panjang Sekali.mp4', {
    labels: [1, 2, 3, 4, 5, 6, ...labels.filter((l) => l.type === 'tag').map((l) => l.id)],
  }),
  media('Tanpa Kreator.mp4', { labels: [8, 9, 22], dim: 'Real' }),
  ...Array.from({ length: 12 }, (_, i) =>
    media(`Serial Contoh part ${i + 1}.mp4`, { series_id: 's1', part_no: i + 1, labels: [1, 5] })
  ),
  media('Gerak Pendek.gif', {
    kind: 'image',
    file: 'g1.gif',
    animated: 1,
    width: 600,
    height: 600,
    labels: [2, 6, 30],
  }),
  ...Array.from({ length: 18 }, (_, i) =>
    media(`Contoh ${String.fromCharCode(65 + i)}.${i % 3 ? 'mp4' : 'jpg'}`, {
      kind: i % 3 ? 'video' : 'image',
      dim: ['2D', '3D', 'Real'][i % 3],
      width: i % 2 ? 1080 : 1920,
      height: i % 2 ? 1920 : 1080,
      labels: [1 + (i % 2), 3 + (i % 2), 5 + (i % 3), 10 + (i % 7), 20 + (i % 12)],
    })
  ),
  // Dua playlist berisi gambar saja: m037 (4 gambar) dan m041 (12 gambar).
  ...[4, 12].flatMap((count) =>
    Array.from({ length: count }, (_, i) =>
      media(`Album ${count}.Part-${String(i + 1).padStart(2, '0')}.jpg`, {
        kind: 'image',
        series_id: `album-${count}`,
        part_no: i + 1,
        width: 1080,
        height: 1920,
        labels: [1, 6, 31],
        created_at: 1_780_000_000,
      })
    )
  ),
];
export const syncPage = {
  head: 1,
  base: 'https://archive.org/download',
  more: false,
  next: { rev: 1, id: 'z' },
  items,
};
