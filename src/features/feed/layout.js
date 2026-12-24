// Ukuran bersama di halaman feed.
import { OVER, SIZE, SPACE } from '../../ui/tokens';

export const SEEK_HIT = 24; // area sentuh garis seek
export const CAPTION_BOTTOM = 16; // jarak keterangan dari tepi bawah halaman
export const PLAYLIST_BOX = SIZE.touch; // tinggi kotak Daftar Putar
export const ALBUM_CAPTION_BOTTOM = 44; // album: di atas titik atau scrubber
export const CHIP_HEIGHT = 36;
export const RAIL_HEIGHT = 290; // tinggi tumpukan tombol kanan

/** Jarak tombol kanan dari bawah: di atas kotak Daftar Putar bila ada. */
export const railBottom = (hasPlaylist) =>
  hasPlaylist ? CAPTION_BOTTOM + PLAYLIST_BOX + SPACE.s : SEEK_HIT + SPACE.s;

/** Bayangan supaya teks dan ikon putih terbaca di atas media terang. */
export const SHADOW = {
  textShadowColor: OVER.textShadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
};
