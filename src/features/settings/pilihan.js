// Pilihan bernilai pendek di Pengaturan: [nilai, nama, keterangan?].
export const CHOICES = {
  theme: {
    title: 'Tema',
    options: [
      ['auto', 'Ikut HP'],
      ['light', 'Terang'],
      ['dark', 'Gelap'],
    ],
  },
  fit: {
    title: 'Rasio',
    options: [
      ['contain', 'Asli', 'Seluruh gambar terlihat'],
      ['cover', 'Penuh', 'Memenuhi layar, tepinya bisa terpotong'],
    ],
  },
  speed: {
    title: 'Tahan untuk cepat',
    options: [
      [1.5, '1,5x'],
      [2, '2x'],
    ],
  },
  recents: {
    title: 'Layar di recent apps',
    options: [
      ['show', 'Tampil', 'Seperti biasa'],
      ['blur', 'Buram', 'Diburamkan saat aplikasi ditinggalkan'],
      ['blank', 'Kosong', 'Pratinjau dikosongkan'],
    ],
  },
};
