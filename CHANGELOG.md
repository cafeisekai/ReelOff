# Changelog

Catatan perubahan ReelOFF. Yang terbaru ada di atas. Catatan lengkap tiap rilis ada di
[docs/rilis](docs/rilis/).

## 3.7.0

- Kunci koleksi: Pengaturan > Feed > Kunci koleksi untuk mengisi, menempel, mengganti, dan menghapus.
  Kunci diuji lewat `GET /v1/viewer` sebelum disimpan di penyimpanan terenkripsi HP, tidak ikut
  cadangan, dan hanya dikirim ke `/v1/sync` dan `/v1/viewer` (`cloudApi.js`, `kunciStore.js`).
- Bila server menolak (401 dengan `reason`), isi koleksi di Feed, Pencarian, halaman Kreator dan
  Pemeran, Disukai, Koleksi, dan Riwayat diganti ajakan mengisi kunci. Tidak ada yang dihapus. Tab
  Lokal tetap jalan. Internet putus atau server galat tidak menutup koleksi.
- Selama server belum mewajibkan kunci, tidak ada yang berubah.

## 3.6.1

- Garis gestur (atau tombol navigasi) Android ikut sembunyi selama layar penuh, termasuk saat lembar
  "Simpan ke koleksi" terbuka di atasnya. Sebelumnya hanya bilah status yang disembunyikan. Usap dari
  tepi untuk memunculkannya sebentar (`BilahTersembunyi.kt`).

## 3.6.0

- Video yang gagal karena jaringan dicoba lagi sendiri dan lanjut dari posisi terakhir. Internet putus
  sampai 60 detik ditunggu tanpa memuat ulang pemutar; lebih lama dari itu dilanjutkan begitu HP
  tersambung lagi. Pindah Wi-Fi ke data seluler memutus sambungan lama saat itu juga.
- Setelah macet, video menunggu cadangan 3,5 detik (sebelumnya 1 detik) supaya tidak macet berulang.
  Mulai awal dan seek tetap 1 detik. Ada di `patches/expo-video.patch`.
- Indeks video disimpan terpisah (`GudangIndeks.kt`, maksimal 200 MB) dan disiapkan untuk 5 video
  berikutnya. Video yang indeksnya tersimpan membaca isi dari internet bersamaan (`BacaIndeks.kt`).
- Video pertama untuk pembukaan aplikasi berikutnya dipilih dan disiapkan sejak sekarang.
- Satu menit sebelum part habis, 20 detik awal part berikutnya disiapkan.

## 3.5.1

- Ketuk dua kali pada gambar kini zoom 75% di titik yang diketuk, dan kembali ke ukuran awal dari
  zoom berapa pun. Menyukai gambar lewat tombol hati. Video tetap seperti semula.
- Gambar versi asli bisa diperbesar sampai 150% (sebelumnya berhenti di 1:1).
- Layar penuh: menahan layar untuk kecepatan cukup 1,2 detik.
- Nama lain Pemeran dan Kreator ditulis @nama.

## 3.5.0

- Awal video berikutnya disiapkan begitu video yang ditonton punya cadangan cukup (`Pemanas.kt`):
  seluruh indeksnya, yang bisa 6 MB untuk video panjang, ditambah beberapa detik isi.
- Video diambil lewat 16 sambungan (sebelumnya 8). Ukuran potongan mengikuti kecepatan sambungan,
  potongan yang macet diambil alih, dan alamat server penyimpanan diingat 15 menit.
- Pengunduh ditulis ulang (`UnduhFile.kt`): sampai 10 sambungan per file, langsung menulis ke folder
  tujuan tanpa digabung atau disalin, dan memakai bagian yang sudah ada di cache pemutar.
- Unduhan tetap jalan saat layar mati atau aplikasi di latar (`LayananUnduh.kt`), dan lanjut sendiri
  setelah internet tersambung lagi. Unduhan mengalah bila video yang ditonton butuh jaringan.
- Mode turbo di Pengaturan: 24 sambungan, cadangan dua menit, tiga video berikutnya disiapkan.
- Halaman Kreator: tab Pemeran, Video, dan Gambar.
- Dialog, pesan singkat, sakelar, dan lingkaran memuat bawaan Android diganti gaya ReelOFF.
- Layar penuh baru (`Fullscreen.js`): ketuk hanya menampilkan kontrol, seek 10 detik per cm, tahan
  2 detik di sisi kanan atau kiri untuk kecepatan 0,25x sampai 4x, kunci layar, tombol sebelumnya dan
  berikutnya, panel daftar putar, dan panel pintasan yang berlaku selama layar penuh dibuka.
- Keluar dari layar penuh di part lain membuka part itu dan melanjutkan posisinya.
- Unduhan 3.4 yang masih dijeda diulang dari awal, karena bentuk potongannya lain.

## 3.4.0

- Tombol HD menampilkan file asli pada resolusi sebenarnya, sampai 16K ke atas. Hanya bagian yang
  terlihat yang dibaca (`KanvasGambar.kt`), jadi memori HP tetap hemat. Sebelumnya gambar di atas
  4096 piksel atau 16 megapiksel dikecilkan ke ukuran layar.
- Zoom berhenti tepat di 1:1 menurut ukuran file sebenarnya, dengan ukuran, persen, dan tombol 1:1.
- File asli diunduh lewat beberapa sambungan sekaligus, dilanjutkan bila terputus, dan disimpan di
  cache HP (paling banyak 512 MB, ikut tombol Kosongkan).
- HD juga ada untuk gambar besar di tab Lokal, dan foto Pemeran dan Kreator memakai cara yang sama.
- Uji di emulator mencocokkan piksel layar dengan file 8K dan 16K (`tools/uji-perangkat`).
- APK pembaruan disimpan sampai versi baru benar-benar terpasang (`src/features/update/alur.js`).
  Bila dicegah Play Protect, dibatalkan, atau aplikasi tertutup, cukup tekan Pasang lagi. Sesudah dua
  kali gagal ada pilihan pemasang bawaan sistem. Sebelumnya setiap kegagalan menghapus APK.
- Unduhan pembaruan bisa dijeda dan dilanjutkan, juga setelah aplikasi ditutup.
- `SudahDiperbarui.kt` membuang APK begitu versi baru terpasang. Sesi pemasangan yang tertinggal
  dibuang saat aplikasi dibuka, dan APK yang tidak jadi dipasang dibuang setelah tujuh hari.

## 3.3.0

- Halaman Pemeran: foto besar, nama lain, bio, jumlah media, dan semua medianya. Ketuk foto untuk
  melihat ukuran aslinya. Dibuka dari Pencarian atau dari nama pemeran di keterangan video.
- Halaman Kreator memakai tata letak yang sama: foto, nama lain, dan bio.
- Pencarian: Pemeran berupa deretan foto bulat, Kreator berupa deretan kotak dengan ikon video.
  Nama lain keduanya ikut dicari.
- Bendera di depan nama negara, dikenali dari namanya tanpa internet (`src/data/negara.js`).
- Sakelar di Pengaturan memakai warna aksen, bukan hijau.
- Isian `person` dari server boleh tidak ada, jadi tetap jalan dengan server lama.

## 3.2.0

- Video diambil lewat 8 sambungan sekaligus (4 saat hemat data), karena Internet Archive membatasi
  kecepatan per sambungan. Kodenya di `modules/reeloff-files` (`UnduhSejajar.kt`), dipasang lewat
  kait kecil di `patches/expo-video.patch`. Bila gagal, video diputar dengan cara lama.
- Video diunduh sampai 30 detik ke depan (8 detik saat hemat data).

## 3.1.0

- Playlist yang semua isinya gambar diam tampil sebagai satu **album** yang digeser ke samping.
- Unduh dan Bagikan di album memakai gambar yang sedang tampil. Sembunyikan berlaku untuk
  seluruh album.
- Tombol rasio saat video dijeda tidak lagi menindih foto kreator.
- Semua ikon memakai satu gaya dari Lucide.

## 3.0.1

- Tab atas di Beranda tidak lagi menembus layar lain (Pengaturan, Koleksi, Kreator, dan lainnya).
- Layar buram di recent apps dipasang begitu aplikasi kehilangan fokus, bukan menunggu dijeda.

## 3.0.0

Tampilan baru bergaya TikTok, dengan navigasi bawah dan tab di bagian atas.

**Baru**

- Layar Feed, Pencarian, Koleksi, Unduhan, dan Pengaturan bergaya TikTok.
- Tab **Lokal** untuk video dan gambar dari folder di HP. Bawaannya folder unduhan ReelOFF.
- Halaman kreator dengan foto profil. Foto diunggah dari APK Admin.
- Pembaruan dari dalam aplikasi, dengan izin pasang sekali.
- Pengaturan baru: hemat data seluler, penyimpanan dan cache, riwayat tontonan, dan layar di recent apps.

**Pindah dari 2.0**

- ReelOFF 3.0 memakai nama paket baru (`io.github.cafeisekai.reeloff`), jadi terpasang berdampingan dengan 2.0.
- Koleksi dipindah lewat **Ekspor cadangan** di 2.0, lalu **Impor** di 3.0.

Langkah lengkapnya ada di [README](README.md#pindah-dari-20).

## 2.0.2

Rilis build 30, versi cloud dari ReelOFF. Dibuat dari commit `dd9b1c5`.

- Rasio di Pengaturan langsung berlaku pada item yang sedang tampil.
- Sinkron selalu mengambil daftar terbaru dari server (2.0.1).
- Feed dan playlist diambil dari server ReelOFF.
- Pencarian dan saringan dihitung di HP, tanpa permintaan ke server.
- Koleksi dan unduhan untuk media dari server.
- Video yang sudah diputar disimpan di cache HP.
- Jalur Discord, PikPak, dan galeri lokal dihapus dari aplikasi.
- Unduhan disimpan ke folder yang dipilih, dengan notifikasi bergambar ikon aplikasi.

Nama paket: `stream.cafeisekai.reeloff`.

## 1.0.0

Versi terakhir dengan tiga sumber: Discord, PikPak, dan Lokal (galeri HP). Build 21, dari commit `21e1db6`.

- Tiga sumber dalam satu feed. Pengaturan bisa mengganti, menambah, atau menghapus sumber.
- Mode acak untuk Discord dan PikPak, mode fokus, serta suka dan koleksi.
- Playlist untuk video yang dipotong per part.
- Carousel gambar bernomor.
- Drop-down channel dan thread dari keterangan video.
- Fullscreen untuk video landscape.
- Cadangan terenkripsi dalam format `.reeloff`.
- Kode dikecilkan (R8 dan penghapusan resource), supaya APK lebih kecil.

Nama paket: `com.elvisthebuilder.offreel.discord`.
