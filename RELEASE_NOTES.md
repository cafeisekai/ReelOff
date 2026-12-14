# ReelOFF {{VERSION}} — Stable

Rilis stabil pertama **ReelOFF**: pemutar media vertikal ala TikTok/Reels untuk Android. Tanpa akun,
tanpa algoritma, tanpa iklan. Putar video dan gambar langsung dari **Discord**, **PikPak**, atau
**galeri HP**.

## Sorotan

- **Tiga sumber, satu feed.** Discord, PikPak, dan Lokal (galeri HP). Pada instalasi baru, ReelOFF
  langsung terbuka di sumber Discord yang sudah terkonfigurasi; semuanya bisa diganti, ditambah,
  atau dihapus kapan saja di Pengaturan.
- **Feed vertikal yang mulus.** Satu geseran, satu video. Mode acak sungguhan untuk Discord dan
  PikPak, mode urut, mode fokus, serta suka dan koleksi.
- **Playlist untuk video yang dipotong.** File besar yang dibagi per part (`film_part1.mp4`,
  `film_part2.mp4`, ...) dikenali otomatis dan diputar berurutan. Pilih part lewat chip **Part**.
- **Carousel gambar.** Gambar bernomor (`pic-001.jpg`, `pic-002.jpg`, ...) digabung menjadi satu
  posting yang bisa digeser ke samping, lengkap dengan indikator titik ala TikTok.
- **Drop-down channel dan thread** langsung dari keterangan video.
- **Fullscreen** untuk video landscape: panel kontrol kaca, seek bar tebal, putar/jeda, lompat
  10 detik, dan status bar tersembunyi otomatis.
- **Cadangan terenkripsi.** Ekspor dan impor seluruh konfigurasi ke penyimpanan lokal atau Google
  Drive dalam satu file `.reeloff` (AES-256-GCM).
- **Ringan.** Splash screen hitam polos, kode dikecilkan (R8 dan penghapusan resource tak terpakai),
  dan pustaka native dikompres, sehingga ukuran APK lebih kecil.

## Pasang

1. Unduh **`{{APK}}`** dari bagian **Assets** di bawah.
2. Buka file tersebut. Jika diminta, izinkan pemasangan dari sumber ini.
3. Rilis ini bisa langsung dipasang menimpa versi sebelumnya; pengaturan dan login tetap tersimpan.

**Persyaratan:** Android 7.0 atau lebih baru, prosesor 64-bit (arm64), dan koneksi internet untuk
sumber Discord dan PikPak.

## Verifikasi unduhan

|         |              |
| ------- | ------------ |
| Ukuran  | {{SIZE}}     |
| SHA-256 | `{{SHA256}}` |
| Commit  | `{{COMMIT}}` |

Periksa dengan `sha256sum {{APK}}` dan pastikan hasilnya sama.

## Yang perlu diketahui

- **Discord:** bot harus diundang ke server dan **Message Content Intent** aktif di Discord
  Developer Portal. Panduan lengkap ada di [DISCORD.md](https://github.com/cafeisekai/ReelOff/blob/main/DISCORD.md).
- **Playlist dan carousel** mengenali pola dari nama file (`part1`, `pt-02`, `(2 of 5)`, `pic-001`).
  Unggah part atau gambar dalam satu rangkaian, di channel atau thread yang sama.
- **Cadangan** memuat token dan data login, jadi simpan file `.reeloff` di tempat yang privat.
  Enkripsinya mencegah file dibuka sembarang orang, tetapi kuncinya ada di dalam aplikasi sehingga
  bukan perlindungan terhadap pihak yang membaca kode sumber.
- Aplikasi ini tidak berasal dari Play Store, jadi Android dapat menampilkan peringatan keamanan umum.

## Riwayat perubahan

**Baru**

- Sumber Discord bawaan pada instalasi baru; urutan sumber: Discord, PikPak, Lokal
- Carousel gambar bernomor dengan indikator titik
- Playlist part otomatis, drop-down thread, dan cadangan terenkripsi
- Mode Fullscreen baru dengan panel kontrol kaca

**Perbaikan**

- Satu geseran tidak lagi melompati video
- Status bar kini benar-benar tersembunyi di mode Fullscreen
- Splash screen menjadi hitam polos

**Teknis**

- Optimasi ukuran APK: R8, penyusutan resource, kompresi pustaka native, dependensi tak terpakai dihapus

---

ReelOFF adalah _fork_ dari [OffReel](https://github.com/elvisthebuilder/OffReel) karya
[elvisthebuilder](https://github.com/elvisthebuilder). Dokumentasi lengkap: [README](https://github.com/cafeisekai/ReelOff#readme).
