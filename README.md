# ReelOFF

**ReelOFF** adalah aplikasi Android untuk menonton video dan gambar secara vertikal, seperti TikTok.
Tanpa akun, tanpa iklan, tanpa algoritma. Tidak ada statistik pemakaian yang dikirim. Riwayat, suka,
dan koleksi hanya tersimpan di HP kamu.

|                  Feed                  |                    Pencarian                     |                     Pengaturan                     |
| :------------------------------------: | :----------------------------------------------: | :------------------------------------------------: |
| ![Tampilan feed](docs/gambar/feed.jpg) | ![Tampilan pencarian](docs/gambar/pencarian.jpg) | ![Tampilan pengaturan](docs/gambar/pengaturan.jpg) |

_Gambar di atas memakai data tiruan, bukan konten sungguhan._

---

## Daftar isi

1. [Cara memasang](#cara-memasang)
2. [Pindah dari 2.0](#pindah-dari-20)
3. [Fitur](#fitur)
4. [Gestur](#gestur)
5. [Masalah umum](#masalah-umum)
6. [Membangun sendiri](#membangun-sendiri)
7. [Kredit dan lisensi](#kredit-dan-lisensi)

---

## Cara memasang

1. Buka halaman rilis di browser HP: `https://github.com/cafeisekai/ReelOff/releases`
2. Pilih rilis yang bertanda **Latest**. Di bagian **Assets**, unduh file **`ReelOFF-v….apk`**.
3. Buka file itu. Jika HP meminta izin **Pasang aplikasi tidak dikenal**, izinkan untuk browser
   atau aplikasi file yang kamu pakai. Lalu kembali dan tekan **Pasang**.
4. Buka **ReelOFF**.

Catatan:

- ReelOFF hanya untuk HP Android 64-bit (arm64). Hampir semua HP beberapa tahun terakhir sudah begitu.
- Rilis bertanda _Pre-release_ adalah versi uji untuk penguji. Pilih yang **Latest** kalau ragu.
- ReelOFF 3.0 memakai **nama paket baru** (`io.github.cafeisekai.reeloff`). Karena itu 3.0 terpasang
  berdampingan dengan 2.0, bukan menimpanya. Data 2.0 tidak ikut pindah otomatis. Lihat
  [Pindah dari 2.0](#pindah-dari-20).
- Mulai 3.0, ReelOFF bisa memperbarui dirinya sendiri. Buka **Pengaturan → Tentang** lalu pilih
  cek pembaruan. Android bisa tetap meminta izin pasang sekali.

---

## Pindah dari 2.0

Koleksi tidak pindah sendiri. Ikuti langkah ini secara berurutan:

1. Di **ReelOFF 2.0**, buka **Pengaturan → Cadangan → Ekspor cadangan**. Simpan file `.reeloff`
   yang terbentuk di tempat yang privat.
2. Pasang **ReelOFF 3.0** (lihat [Cara memasang](#cara-memasang)). Biarkan 2.0 tetap terpasang.
3. Di **ReelOFF 3.0**, buka **Pengaturan → Cadangan → Impor**, lalu pilih file `.reeloff` tadi.
4. Periksa **Koleksi** dan **Disukai** di 3.0. Pastikan isinya sudah lengkap.
5. Baru hapus ReelOFF 2.0 setelah semua sesuai.

Catatan: riwayat tontonan tidak ikut dalam file cadangan.

---

## Fitur

- **Feed.** Satu media per layar. Geser ke atas atau ke bawah untuk pindah. Navigasi di bawah
  berisi Beranda, Koleksi, Unduhan, dan Pengaturan.
- **Tab di bagian atas.** Ketuk **Lokal**, **Disukai**, atau **Feed** untuk pindah. Geser ke samping
  tidak dipakai untuk pindah tab, karena geser ke samping dipakai untuk maju-mundur video.
- **Pencarian.** Hasil dihitung di HP dari daftar yang sudah tersinkron. Ketik minimal tiga huruf
  Latin, atau satu huruf untuk aksara Jepang, Cina, atau Korea. Saringan berupa **Jenis**,
  **Negara**, **Pemeran**, **Kreator**, dan **Tag**. Urutannya bisa **Relevansi**, **A-Z**,
  **Terbaru**, atau **Terlama**.
- **Lokal.** Video dan gambar dari folder di HP. Bawaannya folder unduhan ReelOFF, dengan subfolder
  **Video** dan **Gambar**. Folder lain bisa ditambah atau dilepas di Pengaturan. Menyembunyikan
  media dari feed tidak pernah menghapus file di HP.
- **Disukai dan Koleksi.** Suka disimpan di HP dan tetap ada setelah aplikasi ditutup. Koleksi bisa
  dibuat, diganti namanya, diurutkan, dan dihapus. Satu media boleh masuk beberapa koleksi.
- **Kreator.** Ketuk foto kreator untuk membuka halamannya, berisi foto, nama lain, bio, dan semua
  medianya. Media tanpa kreator ada di halaman **Tanpa kreator**.
- **Pemeran.** Di Pencarian, pemeran tampil sebagai deretan foto bulat dan kreator sebagai deretan
  kotak. Halaman pemeran berisi foto, nama lain,
  bio, dan semua medianya. Ketuk foto untuk melihat ukuran aslinya.
- **Unduhan.** Layar khusus yang dikelompokkan menjadi **Berjalan**, **Menunggu**, **Selesai**, dan
  **Gagal**. Setiap unduhan bisa dijeda, dilanjutkan, dibatalkan, atau diulang.
- **Daftar Putar.** Media yang terdiri dari beberapa part tampil sebagai satu, dengan kotak
  **Daftar Putar** di bawahnya. Ketuk untuk memutar semua part berurutan.
- **Album.** Playlist yang semua isinya gambar diam tampil sebagai satu album. Geser ke samping
  untuk melihat gambar berikutnya.
- **Zoom dan mode HD.** Gambar dan video bisa dicubit untuk diperbesar. Gambar asli dimuat saat
  diperbesar, atau lewat tombol **HD** di layar, pada resolusi sebenarnya sampai 16K ke atas. Zoom
  berhenti di 1:1 (satu piksel gambar = satu piksel layar); tombol **1:1** langsung ke sana.
- **Mode fokus.** Tahan layar untuk menyembunyikan semua tombol. Tahan lagi untuk memunculkannya.
- **Pengaturan.** Tema (ikut HP, Terang, atau Gelap; feed selalu gelap), Rasio (Asli atau Penuh),
  kecepatan tahan (1,5x atau 2x), hemat data seluler, penyimpanan dan cache, riwayat tontonan,
  layar di recent apps, cadangan, dan tentang aplikasi.
- **Hemat data seluler.** Bawaannya mati. Saat aktif dan HP memakai data seluler, gambar HD tidak
  dimuat otomatis dan unduhan baru menunggu Wi-Fi sampai kamu menekan **Unduh sekarang**.
- **Cadangan.** Pengaturan → Cadangan → Ekspor atau Impor, memakai file `.reeloff`. File ini
  dibuat dengan enkripsi, tetapi kuncinya ada di dalam aplikasi. Jadi simpan file cadangan di
  tempat yang privat.
- **Layar di recent apps.** Pilihan **Tampil**, **Buram** (bawaan), atau **Kosong**. Pilihan Kosong hanya ada
  di Android 13 ke atas.

---

## Gestur

| Gestur                                                     | Fungsi                                                                                                                                      |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| Geser atas / bawah                                         | Pindah ke media berikutnya atau sebelumnya                                                                                                  |
| Ketuk sekali pada video                                    | Jeda atau lanjut                                                                                                                            |
| Ketuk dua kali pada video                                  | Suka, dengan animasi hati                                                                                                                   |
| Ketuk dua kali pada gambar                                 | Zoom 75% di titik itu. Ketuk dua kali lagi untuk kembali                                                                                    |
| Tahan di kiri atau tengah layar (sekitar 0,4 detik)        | Mode fokus: tombol hilang. Tahan lagi untuk memunculkannya                                                                                  |
| Tahan di seperempat kanan layar, saat video sedang diputar | Maju cepat selama ditahan. Kecepatannya diatur di Pengaturan                                                                                |
| Geser kiri / kanan di video                                | Maju atau mundur. Satu usapan selebar layar sekitar 90 detik, atau seluruh video kalau lebih pendek. Posisi baru dipakai saat jari diangkat |
| Sentuh atau seret garis progres                            | Lompat ke posisi tertentu                                                                                                                   |
| Cubit dua jari                                             | Perbesar atau perkecil. Saat diperbesar, seret dengan satu jari untuk menggeser gambar                                                      |
| Ketuk foto kreator                                         | Membuka halaman kreator                                                                                                                     |
| Ketuk tagar di keterangan                                  | Membuka Pencarian dengan label itu sudah terpilih; nama pemeran membuka halamannya                                                          |

---

## Masalah umum

| Masalah                                 | Yang bisa dicoba                                                                                      |
| :-------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| Feed tidak berubah                      | Di Beranda, ketuk tombol tengah di bawah untuk sinkron. Feed butuh internet, jadi cek koneksi         |
| Tab Lokal kosong atau minta izin        | Izinkan akses video dan gambar. Kalau folder kosong, tekan **Pilih folder**                           |
| Unduhan berstatus "Menunggu Wi-Fi"      | Hemat data seluler sedang aktif. Tekan **Unduh sekarang** atau matikan pilihan itu                    |
| Koleksi kosong setelah pindah dari 2.0  | Ulangi **Impor** dengan file `.reeloff` dari 2.0                                                      |
| Isi video masih terlihat di recent apps | Di Pengaturan, pilih **Kosong** pada layar di recent apps (Android 13 ke atas)                        |
| Pembaruan tidak muncul                  | Cek manual di Pengaturan → Tentang. Tanpa internet, pembaruan tidak dicek otomatis                    |
| Pemasangan dicegah Play Protect         | Tekan **Pasang lagi**. APK masih tersimpan, jadi tidak diunduh ulang                                  |
| Pemasangan pembaruan diminta izin       | Izinkan **Pasang aplikasi tidak dikenal** untuk ReelOFF                                               |
| Memori atau cache terasa penuh          | Pengaturan → Penyimpanan dan cache → **Kosongkan**. Koleksi, riwayat, dan unduhan tidak ikut terhapus |
| Semua tombol hilang                     | Itu mode fokus. Tahan layar di kiri atau tengah untuk memunculkannya lagi                             |

---

## Membangun sendiri

APK bisa dibangun otomatis oleh GitHub Actions, tanpa komputer. Ikuti aturan ini:

- Push ke cabang `v3` atau `dev` membuat APK uji. APK itu menggantikan satu pra-rilis uji yang tetap.
- Push ke `main` dengan versi yang belum punya rilis membuat rilis stabil, lengkap dengan APK dan
  `latest.json` untuk fitur pembaruan.
- Push ke `main` dengan versi yang sudah dirilis hanya menjalankan uji, tanpa rilis baru.

Untuk mencoba di komputer, butuh Node.js dan pnpm:

```bash
pnpm install   # pasang dependensi
pnpm lint      # cek gaya kode
pnpm test      # uji logika
pnpm format    # rapikan format
pnpm android   # jalankan di HP Android (butuh Android Studio)
```

Panduan arsitektur dan cara merilis ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).
Aturan kontribusi ada di [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Kredit dan lisensi

- **OffReel.** ReelOFF adalah turunan (_fork_) dari [OffReel](https://github.com/elvisthebuilder/OffReel)
  buatan [elvisthebuilder](https://github.com/elvisthebuilder). Dasar aplikasi, termasuk feed
  vertikal dan gestur, berasal dari proyek itu. Proyek OffReel tidak mencantumkan lisensi.
  Repo ini tidak menambahkan lisensi untuk seluruh kode.
- **Font TikTok Sans.** ReelOFF memakai font [TikTok Sans](https://github.com/tiktok/TikTokSans)
  lewat paket `@expo-google-fonts/tiktok-sans`. Font ini dirilis dengan
  [lisensi SIL Open Font License 1.1 (OFL 1.1)](https://github.com/tiktok/TikTokSans).
  Lisensinya ada di [assets/TikTokSans-OFL.txt](assets/TikTokSans-OFL.txt).
- **Ikon.** Ikon dari [Lucide](https://lucide.dev) (lisensi ISC, sebagian MIT dari Feather),
  dirakit menjadi satu huruf ikon oleh [tools/ikon/bangun.py](tools/ikon/bangun.py). Lisensinya
  ada di [assets/ikon/LISENSI.txt](assets/ikon/LISENSI.txt). Ikon ReelOFF tidak diambil dari
  aplikasi TikTok.
- ReelOFF adalah proyek pribadi dan tidak berafiliasi dengan TikTok atau OffReel.
- Pakai hanya untuk konten yang memang boleh kamu akses.
