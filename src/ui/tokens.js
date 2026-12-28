// Satu-satunya tempat kode warna, ukuran, dan font ditulis. Komponen lain mengambil dari sini
// (warna tema lewat useTheme()).

export const DARK = {
  bg: '#121212',
  bgSoft: '#000000',
  card: '#1F1F1F',
  sheet: '#121212', // lembar bawah
  input: '#2A2A2A',
  line: '#2E2E2E',
  text: '#F5F5F5',
  muted: '#9A9A9A',
  accent: '#FF2B54',
  on: '#FF2B54', // sakelar menyala, sama dengan aksen
  photo: '#322F38', // latar foto pemeran (fotonya bisa transparan)
};

export const LIGHT = {
  bg: '#FFFFFF',
  bgSoft: '#F5F5F5',
  card: '#FFFFFF',
  sheet: '#FFFFFF',
  input: '#F1F1F1',
  line: '#E6E6E6',
  text: '#111111',
  muted: '#6B6B6B',
  accent: '#FF2B54',
  on: '#FF2B54',
  photo: '#ECE8F0',
};

// Feed dan pemutar selalu gelap, di kedua tema.
export const FEED = { ...DARK, bg: '#000000', sheet: '#1F1F1F', text: '#FFFFFF' };

// Warna di atas gambar atau video: tidak ikut tema.
export const OVER = {
  black: '#000000',
  white: '#FFFFFF',
  dim: 'rgba(255,255,255,0.7)', // teks kedua, tab tidak aktif
  faint: 'rgba(255,255,255,0.28)', // sisa garis seek
  hair: 'rgba(255,255,255,0.15)', // garis sangat tipis
  box: 'rgba(56,56,56,0.72)', // kotak Daftar Putar
  chip: 'rgba(40,40,40,0.75)', // chip Layar penuh, tombol kaca
  shade0: 'rgba(0,0,0,0)', // gradasi di belakang keterangan
  shade1: 'rgba(0,0,0,0.55)',
  toast: 'rgba(66,66,66,0.97)', // pesan singkat
  textShadow: 'rgba(0,0,0,0.6)',
  scrim: 'rgba(0,0,0,0.5)', // latar di belakang lembar bawah
  select: 'rgba(255,43,84,0.35)', // lapisan kartu terpilih
  saved: '#FFC933',
  liked: '#FF2B54',
};

export const FONT = {
  400: 'TikTokSans_400Regular',
  500: 'TikTokSans_500Medium',
  600: 'TikTokSans_600SemiBold',
  700: 'TikTokSans_700Bold',
};

export const TYPE = {
  display: { fontSize: 28, weight: 700, lineHeight: 34 },
  title: { fontSize: 17, weight: 700, lineHeight: 22 },
  body: { fontSize: 15, weight: 500, lineHeight: 20 },
  caption: { fontSize: 13, weight: 400, lineHeight: 18 },
  nav: { fontSize: 11, weight: 500, lineHeight: 14 },
  clock: { fontSize: 32, weight: 700, lineHeight: 40, fontVariant: ['tabular-nums'] },
};

export const MAX_FONT_SCALE = 1.3;

export const SPACE = { xs: 4, s: 8, m: 12, l: 16, xl: 24 };
export const RADIUS = { s: 4, m: 8, l: 12, pill: 999 };
export const SIZE = {
  topBar: 48,
  nav: 50, // tanpa area aman bawah
  touch: 44,
  rail: 72, // jalur tombol kanan di feed; teks tidak boleh masuk
  avatar: 48,
};
