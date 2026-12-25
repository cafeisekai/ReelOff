// Ukuran bersama di halaman feed.
import { OVER, SIZE, SPACE } from '../../ui/tokens';

export const SEEK_HIT = 24; // area sentuh garis seek
export const CAPTION_BOTTOM = 16; // jarak keterangan dari tepi bawah halaman
export const PLAYLIST_BOX = SIZE.touch; // tinggi kotak Daftar Putar
export const ALBUM_CAPTION_BOTTOM = 44; // album: di atas titik atau scrubber
export const CHIP_HEIGHT = 36;
// Tombol kanan: foto kreator, lalu suka, simpan, bagikan, menu. Tingginya dihitung dari ukuran
// yang sama dengan yang dipakai SideButtons, supaya tombol rasio di atasnya tidak menindih.
export const RAIL_WIDTH = SIZE.rail - SPACE.m;
export const RAIL_BUTTON = SIZE.touch + 4;
export const AVATAR_BOX = SIZE.avatar + 10; // ditambah tanda +
export const RAIL_HEIGHT = AVATAR_BOX + SPACE.s + 4 * (SPACE.m + RAIL_BUTTON);
export const FIT_TOGGLE = 40;

/** Jarak tombol kanan dari bawah: di atas kotak Daftar Putar bila ada. */
export const railBottom = (hasPlaylist) =>
  hasPlaylist ? CAPTION_BOTTOM + PLAYLIST_BOX + SPACE.s : SEEK_HIT + SPACE.s;

/** Bayangan supaya teks dan ikon putih terbaca di atas media terang. */
export const SHADOW = {
  textShadowColor: OVER.textShadow,
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
};
