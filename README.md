# ReelOFF

**ReelOFF** adalah aplikasi Android untuk menonton video secara vertikal ala TikTok/Reels, tanpa akun,
tanpa algoritma, dan tanpa iklan. Sumber videonya bisa dari **galeri HP**, **channel Discord**, atau
**akun PikPak**.

ReelOFF adalah _fork_ dari [OffReel](https://github.com/elvisthebuilder/OffReel) buatan
[elvisthebuilder](https://github.com/elvisthebuilder). Kerangka dasarnya (feed vertikal galeri,
gestur, mode Vault) berasal dari proyek itu. Semua yang ada di bagian
[Apa yang ditambahkan](#apa-yang-ditambahkan-dari-offreel-asli) dibangun di atas dasar tersebut.

---

## Daftar isi

1. [Fitur](#fitur)
2. [Apa yang ditambahkan dari OffReel asli](#apa-yang-ditambahkan-dari-offreel-asli)
3. [Cara memasang di HP](#cara-memasang-di-hp)
4. [Cara memakai](#cara-memakai)
5. [Sumber 1: Galeri HP](#sumber-1-galeri-hp)
6. [Sumber 2: Channel Discord](#sumber-2-channel-discord)
7. [Sumber 3: PikPak](#sumber-3-pikpak)
8. [Mengatasi masalah](#mengatasi-masalah)
9. [Membangun APK sendiri](#membangun-apk-sendiri)
10. [Untuk pengembang](#untuk-pengembang)
11. [Kredit dan catatan](#kredit-dan-catatan)

---

## Fitur

- **Feed vertikal** yang digeser naik/turun, satu video penuh layar per halaman.
- **Tiga sumber**, dengan urutan ini: **Discord**, **PikPak**, dan **Lokal** (galeri HP). Pada
  instalasi baru, ReelOFF langsung terbuka di sumber Discord bawaan; semuanya bisa diganti,
  ditambah, atau dihapus di Pengaturan.
- **Carousel gambar**: gambar yang namanya bernomor berurutan (`pic-001.jpg`, `pic-002.jpg`, ...)
  digabung jadi satu posting yang bisa digeser ke samping, dengan indikator titik ala TikTok.
  Hanya gambar dalam satu channel dengan nama dasar sama yang digabung, dengan toleransi celah nomor
  kecil (misalnya 001, 002, 004 karena satu gambar dihapus); gambar tunggal tetap tampil biasa.
  Nama hasil `rname` dikenali penuh: `img-001.jpg` sampai `img-999.jpg`, dan `img-1000.jpg` ke atas
  (4 sampai 5 digit hanya dibaca setelah tanda hubung, supaya nama kamera seperti `IMG_2034.jpg`
  tidak dianggap satu set).
  Kalau satu album terpotong di batas muatan feed, album dilengkapi dari katalog saat muncul di
  layar. Menyukai album menyimpan semua gambarnya ke koleksi, dan membukanya kembali dari koleksi
  memuat seluruh album.
- **Zoom cubit pada gambar dan video**: cubit dengan dua jari untuk memperbesar dan memperkecil;
  titik di antara jari tetap berada di bawah jari. Saat diperbesar, seret satu jari untuk
  menggeser, dan feed serta carousel tidak ikut bergulir sampai kembali ke ukuran normal. Cubit
  yang berakhir di luar batas memantul kembali. Ketukan (suka dua kali, ganti tampilan, tahan untuk
  mode fokus) tetap bekerja. Pada video yang diperbesar, tombol dan keterangan tetap di tempatnya.
  Batas zoom mengikuti resolusi (minimal 4x, maksimal 16x).
- **Dua tingkat kualitas gambar (HD)**: feed menampilkan salinan ringan (maksimal 1600 px, dibuat
  proxy media Discord) supaya cepat dan hemat data serta memori. Tombol **HD** di tempat tombol
  Fullscreen (bar atas, atau kolom tombol di layar playlist dan koleksi) memuat gambar **asli**,
  dan itu juga terjadi otomatis begitu gambar diperbesar lebih dari 1,5x; versi asli muncul
  menimpa salinan ringan tanpa kedip. Gambar asli dimuat dengan resolusi penuh (memakai
  `expo-image`; pustaka bawaan React Native mengecilkan gambar sebesar layar sehingga hasil
  zoom terlihat lembut). Foto yang terlalu besar untuk didekode utuh (lebih dari 16 megapiksel atau
  4096 px di sisi panjang) dimuat sebagai salinan terbesar yang aman, bukan diperkecil sebesar
  layar. Unduhan selalu mengambil file asli. Tombol HD tidak muncul untuk gambar kecil atau GIF.
- **Scrubber album panjang**: album dengan 9 gambar atau lebih memakai bilah geser tipis berkaca
  di bawah, bukan titik. Sentuh dan seret di sepanjang bilah untuk berpindah cepat (dari 1 ke 97
  sekali geser); gelembung menunjukkan pratinjau kecil dan "97 / 100", dan album melompat ke sana
  saat jari dilepas. Album pendek tetap memakai titik ala TikTok.
- **Unduh dari album atau seri**: tombol **Simpan ke Galeri** pada album bertanya **Slide ini**
  (nomor slide yang sedang dilihat) atau **Seluruh album**. Pada video yang terdiri dari beberapa
  part, pilihannya **Part ini saja** atau **Semua part**. Unduhan banyak file berjalan satu per
  satu dengan progres ("Mengunduh 7/100"), dan ketuk tombol itu lagi untuk membatalkan (yang sudah
  terunduh tetap tersimpan).
- **Manajer unduhan**: setelah menekan **Unduh**, pop-up langsung menutup dan unduhan berjalan di
  antrean. Progresnya tampil sebagai persen dengan panah bawah di kolom kiri atas (di bawah indikator
  sinkronisasi dan di atas Fullscreen, tidak saling menumpuk) dan di notifikasi; ketuk indikator
  untuk membuka daftar unduhan dengan kecepatan, sisa waktu, jeda, lanjut, dan batalkan. Unduhan
  dipercepat dengan cara seperti IDM: file besar dipotong menjadi blok 2 sampai 8 MB dan beberapa
  koneksi paralel masing-masing mengambil blok berikutnya yang kosong lewat permintaan `Range` (koneksi
  yang cepat otomatis mengambil lebih banyak blok), tiap blok dicoba ulang kalau gagal, tautan yang
  kedaluwarsa diperbarui otomatis dari pesan Discord-nya, dan blok yang sudah selesai tidak diunduh
  lagi saat dilanjutkan setelah jeda atau app ditutup. File kecil atau server tanpa dukungan
  `Range` diunduh utuh. Hingga 3 file berjalan bersamaan.
- **Folder unduhan**: di Pengaturan → UNDUHAN kamu memilih folder (bawaan `Download/ReelOFF`), dan
  video serta gambar otomatis masuk ke subfolder **Video** dan **Gambar**. Menulis ke folder
  sendiri butuh izin **Akses semua file** (Android tidak mengizinkan app menulis file besar ke
  folder pilihan lewat pemilih folder biasa); tanpa izin itu unduhan masuk ke galeri seperti
  sebelumnya. Notifikasi progres juga diminta izinnya (sekali saat unduhan pertama, atau lewat
  pengaturan).
- **Info file**: tombol di menu yang menampilkan nama, ukuran piksel, dan ukuran file seperti yang
  tersimpan di Discord. Aplikasi membuka file asli itu (bukan versi proxy yang dikecilkan), jadi
  membandingkannya dengan file aslimu menunjukkan apakah Discord atau konversi mengubah kualitas.
- **Seek bar pintar**: saat video diputar hanya berupa garis tipis. Saat dijeda, bar membesar,
  menampilkan waktu, dan pindah ke atas panel tombol sehingga mudah disentuh.
- **Geser kiri/kanan untuk maju-mundur**: usap horizontal di layar, dan tampil pratinjau `+12s`/`−8s`.
- **Cadangan konfigurasi** (Pengaturan → CADANGAN): ekspor semua pengaturan (sumber Discord/PikPak
  beserta token, koleksi, tampilan) ke satu file `.reeloff`, ke folder lokal atau lewat menu
  bagikan ke Google Drive. Impor dari file itu (pemilih file Android juga menampilkan Drive).
  File dienkripsi AES-256-GCM dengan kunci turunan SHA-256 dan IV acak per file; file yang diubah
  ditolak. Catatan jujur: kuncinya ada di dalam aplikasi (dan repo ini publik), jadi ini mencegah
  file dibuka pihak lain secara biasa, bukan perlindungan terhadap orang yang membaca kode sumber.
  Simpan file di tempat privat karena memuat token bot.
- **Tombol Fullscreen** (ikon saja, tepat di bawah ikon refresh) untuk video landscape: layar
  diputar otomatis ke mode miring, status bar HP disembunyikan, dan semua gestur tetap berfungsi.
  Di Fullscreen ada panel kaca di bawah: putar/jeda, mundur/maju 10 detik, waktu, dan seek bar
  tebal berujung bulat.
- **Ikon play modern** saat video dijeda.
- **Tampilan ala TikTok**: tombol di sisi kanan, keterangan di kiri bawah, bilah atas bertab, dan
  seek bar tipis di tepi bawah.
- **Mode fokus**: tahan layar untuk menyembunyikan semua tombol.
- **Mode acak yang benar-benar acak** untuk Discord dan PikPak (lihat di bawah).
- **Suka dan Koleksi**: simpan video ke "Disukai" atau koleksi buatan sendiri, seperti TikTok.
- **Aman untuk privasi**: token bot Discord dan kata sandi PikPak disimpan terenkripsi di HP, tidak
  dikirim ke server lain selain layanan aslinya.

### Mode fokus

Tahan layar (bagian kiri atau tengah) sampai terasa getar. Semua tombol dan keterangan hilang,
tersisa video dan **seek bar tipis** di tepi bawah. Mode ini **menetap** saat kamu menggeser ke video lain. Geser kiri/kanan
untuk seek, ketuk untuk jeda, dan geser atas/bawah untuk pindah video tetap berfungsi. Tahan lagi
untuk mengembalikan tampilan.

### Gestur

| Gestur                              | Fungsi                                                                                                          |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| Geser atas / bawah                  | Video berikutnya / sebelumnya                                                                                   |
| Geser **kiri / kanan**              | Mundur / maju. Satu usapan selebar layar sekitar 90 detik                                                       |
| Ketuk sekali                        | Jeda / lanjut                                                                                                   |
| Ketuk dua kali                      | Suka (getar + animasi hati). Masuk ke koleksi “Disukai”                                                         |
| Tahan (kiri/tengah)                 | **Mode fokus**: sembunyikan semua tombol. Tahan lagi untuk kembali                                              |
| Tahan (sisi kanan)                  | Percepat putar selama ditahan                                                                                   |
| Seek bar (tepi bawah)               | Selalu tampil tipis, juga di mode fokus. Saat dijeda ia menebal: sentuh atau seret untuk melompat               |
| Ikon **Fullscreen** (bawah refresh) | Putar layar ke landscape (muncul hanya di video landscape)                                                      |
| Ikon **Keluar** (di Fullscreen)     | Kembali ke mode potret. Memudar sendiri; sentuh layar untuk memunculkannya. Tombol Kembali di HP juga berfungsi |
| Seek bar (di Fullscreen)            | Tebal, di dalam panel kaca. Sentuh atau seret untuk melompat; panel tetap tampil selama dijeda atau diseret     |
| Ikon **penanda buku** (sisi kanan)  | Simpan video ke koleksi                                                                                         |
| Ikon **hati** (sisi kanan)          | Suka / batal suka                                                                                               |
| Tab **Koleksi** (atas)              | Buka halaman **Koleksi**                                                                                        |
| Ikon roda gigi (kanan atas)         | Pengaturan sumber video, rasio tampilan, dan kecepatan                                                          |
| **#channel** (kiri bawah, Discord)  | Ketuk untuk memilih channel lain dari daftar kecil. Ketuk di luar daftar untuk menutup                          |

---

## Apa yang ditambahkan dari OffReel asli

OffReel asli hanya memutar video dari galeri HP. ReelOFF menambahkan:

| Fitur baru                         | Penjelasan singkat                                                                                          |
| :--------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| **Sumber Channel Discord**         | Memutar video, GIF, dan gambar dari channel Discord lewat bot. Mendukung banyak channel dan pesan _forward_ |
| **Sumber PikPak**                  | Login akun PikPak, pilih folder, lalu putar videonya sebagai feed                                           |
| **Seek bar yang tidak mengganggu** | Garis tipis saat diputar, membesar dan naik ke atas panel tombol saat dijeda                                |
| **Geser untuk seek**               | Usap kiri/kanan untuk maju/mundur dengan pratinjau waktu                                                    |
| **Fullscreen sendiri**             | Memutar layar ke landscape dengan semua gestur tetap aktif (versi bawaan platform tidak bisa digeser)       |
| **Mode fokus**                     | Ketuk-tahan menyembunyikan semua tombol secara permanen sampai ditahan lagi                                 |
| **Acak sungguhan**                 | Discord diambil dari titik acak di seluruh riwayat channel, PikPak dijelajahi acak lintas folder            |
| **Suka permanen**                  | Suka tersimpan di HP (tidak hilang saat aplikasi ditutup), masuk ke koleksi "Disukai"                       |
| **Koleksi**                        | Buat, ganti nama, urutkan, hapus koleksi. Simpan video dari sumber mana pun, lalu putar sebagai feed        |
| **Ikon play baru**                 | Lencana bulat buram dengan ikon play yang membulat, menggantikan ikon lama                                  |
| **Ikon dan splash baru**           | Ikon aplikasi dan layar pembuka memakai gambar sendiri                                                      |
| **Nama ReelOFF**                   | Nama aplikasi, teks di dalam aplikasi, dan nama file APK                                                    |
| **Build otomatis**                 | GitHub Actions membangun APK setiap ada perubahan dan menerbitkannya di halaman Releases                    |

Rincian teknis perubahan ada di riwayat commit repo ini. Setiap fitur dipisah menjadi satu commit
supaya mudah dilacak.

---

## Cara memasang di HP

1. Buka halaman **Releases** repo ini di browser HP:
   `https://github.com/cafeisekai/ReelOff/releases`
2. Pilih rilis berlabel **Latest** (rilis stabil), lalu unduh file **`ReelOFF-v….apk`** dari bagian
   **Assets**. Rilis berlabel _Pre-release_ adalah build uji.
3. Buka file yang sudah diunduh. Kalau HP menanyakan izin, aktifkan **Izinkan pemasangan dari sumber ini**
   untuk browser atau file manager yang kamu pakai, lalu kembali dan tekan **Install**.
4. Buka **ReelOFF**.

Catatan:

- APK dibuat untuk HP Android 64-bit (arm64), yaitu hampir semua HP keluaran beberapa tahun terakhir.
- Versi baru bisa langsung dipasang menimpa versi lama. Pengaturan dan login tetap tersimpan karena
  ID paketnya sama (`com.elvisthebuilder.offreel.discord`).
- Aplikasi ini tidak diunduh dari Play Store, jadi Android bisa menampilkan peringatan keamanan umum.
  Itu normal untuk aplikasi pribadi.

---

## Cara memakai

Saat pertama dibuka, pilih salah satu sumber di layar awal. Sumber bisa diganti kapan saja lewat ikon
roda gigi di kanan atas.

| Layar awal                 | Isi                                    |
| :------------------------- | :------------------------------------- |
| Live Auto-Sync OS Gallery  | Semua video di HP, tersinkron otomatis |
| Custom Select Manually     | Video di HP yang dipilih sendiri       |
| Putar dari Channel Discord | Media dari channel Discord             |
| Putar dari PikPak          | Video dari akun PikPak                 |

---

## Sumber 1: Galeri HP

Ini fitur bawaan OffReel dan bekerja tanpa internet.

- **Sinkron otomatis (Live Auto-Sync OS Gallery)**: semua video di HP langsung masuk feed, dan video baru
  ikut masuk sendiri.
- **Pilih manual (Custom Select Manually / Custom Vault)**: pilih sendiri video mana yang masuk feed lewat tombol **+**.
- Video asli di galeri **tidak pernah dihapus** oleh aplikasi ini.

Saat pertama dipakai, aplikasi meminta izin membaca video di HP. Izinkan supaya feed bisa terisi.

---

## Sumber 2: Channel Discord

Aplikasi membaca pesan sebuah channel Discord lewat **bot** milikmu, lalu memutar semua video, GIF,
dan gambar di dalamnya sebagai feed.

**Yang dibutuhkan**: akun Discord, satu bot buatanmu sendiri, dan bot itu harus ada di server tempat
channel berada.

### Langkah 1. Buat bot (cukup sekali)

1. Buka <https://discord.com/developers/applications> dan klik **New Application**. Beri nama bebas.
2. Buka menu **Bot** di sebelah kiri:
   - Klik **Reset Token**, lalu salin token yang muncul. Simpan baik-baik dan jangan dibagikan ke siapa pun.
   - Aktifkan **Message Content Intent**. Tanpa ini, lampiran pesan terbaca kosong.
3. Buka menu **General Information** dan salin **Application ID**.

### Langkah 2. Undang bot ke server

Mengundang bot butuh izin **Manage Server** di server itu. Buka link ini di browser dan ganti
`APP_ID` dengan Application ID tadi:

```
https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=66560
```

Izin `66560` hanya berarti **melihat channel dan membaca riwayat pesan**. Bot tidak bisa mengirim
pesan, menghapus, atau mengubah server. Kalau server bukan milikmu, kirim link itu ke admin servernya.

### Langkah 3. Hubungkan di ReelOFF

1. Di Discord: **Settings → Advanced → Developer Mode**, aktifkan.
2. Tekan lama nama channel yang diinginkan, lalu pilih **Copy Channel ID** atau **Copy Link**.
3. Di ReelOFF, pilih **Putar dari Channel Discord**.
4. Tempel **token bot**, tempel **Channel ID atau link**, tekan **＋**, lalu **Simpan & Putar**.

### Hal yang perlu diketahui

- Feed tidak ada habisnya: pesan lama dimuat otomatis saat kamu mendekati akhir.
- Mendukung lampiran video dan gambar, GIF dari Tenor/Giphy, dan pesan yang di-_forward_.
- Bisa memakai beberapa channel sekaligus. Di kiri bawah video tertulis **@NamaServer #channel**;
  ketuk **#channel** untuk membuka daftar kecil dan pindah channel (atau pilih **Semua channel**).
  Daftar ditutup dengan mengetuk di luar daftar.
- **Sertakan thread** (di pengaturan Discord): video di dalam thread channel ikut diputar, begitu
  juga postingan **forum** (channel forum selalu membaca thread-nya). Yang terbaca: semua thread
  aktif dan 300 thread publik terarsip terbaru per channel. Thread **privat** hanya terbaca kalau
  bot sudah ditambahkan ke thread itu.
- **Drop-down thread**: kalau channel punya thread, di keterangan video muncul chip thread di
  samping chip channel. Ketuk untuk memilih satu thread saja, **Semua thread**, atau **Hanya
  channel utama**. Memilih thread dari channel lain otomatis pindah ke channel itu.
- **Playlist (video yang dipotong)**: batas unggah Discord 500 MB, jadi video besar dipotong dan
  diunggah per part. Nama file yang mengandung `part1`, `part-21`, `pt-02`, `bagian 4`, `p5`, atau
  `(2 of 5)` dikenali sebagai part. Di feed, part diputar seperti video biasa dan di keterangan
  muncul chip **Playlist · Part N**. Ketuk chip itu untuk membuka layar playlist: isinya hanya
  part-part video itu, dimulai dari part yang kamu ketuk, berurutan, dan berhenti di part terakhir
  (part terakhir mengulang). Di dalamnya chip **Part** membuka daftar untuk lompat ke part lain.
  Tombol turun (chevron) menutup playlist dan kembali ke feed di posisi semula. Lanjut otomatis
  ke part berikutnya bisa dimatikan di pengaturan Discord. Daftar part dilengkapi dari katalog
  lokal, jadi part yang diunggah berjauhan tetap ikut. Nama yang hanya berakhiran angka
  (`klip_2`) tidak menampilkan chip. Playlist hanya aktif di feed Discord.
- **Feed hanya menampilkan part pertama**: dari video yang dipotong, feed hanya memuat part pertama
  (atau part terkecil yang ada) dan chip menunjukkan jumlah part, misalnya **Playlist · 21 part**.
  Part lainnya dibuka lewat playlist. Bisa dimatikan di pengaturan Discord ("Feed: hanya part
  pertama"). Jumlah part diketahui dari katalog, jadi sebelum katalog selesai diindeks, sebagian
  part lanjutan masih bisa tampil di feed.
- **Pencarian** (ikon kaca pembesar di kanan atas, mode Discord): mencari nama file video dan gambar
  serta nama thread di katalog lokal, tanpa permintaan ke Discord. Kata yang diketik harus ada
  semuanya, tanpa peduli huruf besar-kecil, aksen, atau tanda `-` `_` `.`. Part dari satu video
  tampil sebagai satu hasil **Playlist** (ketuk untuk membuka seluruh part), gambar bernomor sebagai
  satu **Album**, dan nama thread (misalnya "dailymotion") sebagai hasil **Thread** yang membuka
  thread itu di feed. Bawaannya mencari di channel yang sedang diputar beserta thread-nya; chip
  **Semua channel** melebarkannya. Pencarian memakai katalog, jadi yang belum selesai diindeks
  belum bisa ditemukan. Hasil menampilkan thumbnail kecil (sekitar 200 px) dari video atau gambar
  pertama, hanya untuk baris yang sedang tampil, dan disimpan di folder cache app (maksimal 30 MB;
  yang paling lama tidak dipakai dihapus lebih dulu). Thumbnail muncul instan dan tetap ada saat
  offline; ukurannya terlihat di sheet katalog (ketuk indikator sinkronisasi) bersama tombol
  **Hapus thumbnail**. Thumbnail bukan bagian dari cadangan dan bisa dibuat ulang kapan saja.
  **Hasil pencarian diputar sebagai satu feed**: ketuk sebuah hasil dan hasil-hasil itu diputar
  berurutan dimulai dari yang diketuk; geser ke atas untuk hasil sebelumnya, ke bawah untuk
  berikutnya (misalnya mencari "Canon" dan mengetuk Ep.02: di atasnya Ep.01, di bawahnya Ep.03).
  Tombol **Putar semua** memulai dari hasil pertama. Urutannya bisa diganti: **Nama (urut)**
  (bawaan; "Ep.2" sebelum "Ep.10") , **Terbaru**, atau **Relevan**. Hasil berupa playlist
  dibentangkan menjadi part-partnya, sedangkan album tetap satu item. Link media baru dicari saat
  item mendekati layar, jadi daftar panjang tidak membuat pembukaan lambat.
- **Katalog lokal**: selama app terbuka, ReelOFF mengindeks nama file semua channel dan thread
  Discord ke penyimpanan HP (hanya metadata: ID pesan, nama file, nomor part; tautan media tidak
  disimpan karena kedaluwarsa). Ini dasar untuk pencarian dan playlist. Prosesnya berjalan di latar
  tanpa memblokir feed, dilanjutkan otomatis kalau terputus, dan dijeda saat app ke latar. Selama
  masih mengindeks, di kolom kiri atas muncul indikator persen di antara tombol refresh dan
  Fullscreen; ketuk untuk melihat detail atau mengindeks ulang. Persennya perkiraan (dari rentang
  waktu yang sudah dilewati), karena Discord tidak memberi tahu jumlah pesan. Setelah indeks awal
  selesai, hanya pesan baru yang diambil. Yang ditampilkan feed dan belum terjangkau sinkronisasi
  (upload baru, atau bagian riwayat yang belum sampai) juga dicatat langsung tanpa permintaan
  tambahan.
- Menu **⋮** menyediakan **Simpan ke Galeri**, **Buka di Discord**, dan **Sembunyikan dari Feed**.
- Link media Discord kedaluwarsa sekitar 24 jam. Feed dimuat ulang otomatis saat aplikasi dibuka
  kembali setelah lebih dari 6 jam, atau saat ada video yang gagal diputar.
- Panduan lebih rinci ada di [DISCORD.md](DISCORD.md).

---

## Sumber 3: PikPak

Memutar video dari akun PikPak-mu sebagai feed vertikal.

1. Di layar awal pilih **Putar dari PikPak** (atau ikon roda gigi → **PikPak**).
2. Masuk dengan email atau nomor HP dan kata sandi akun PikPak.
3. Pilih **Folder sumber**. Bawaannya semua file. Ada pilihan **termasuk subfolder** dan **urutan acak**.
4. Tekan **Simpan & Putar**.

Catatan:

- PikPak tidak punya API resmi untuk umum. ReelOFF memakai cara yang sama dengan aplikasi PikPak,
  jadi suatu hari bisa berhenti bekerja kalau PikPak mengubah sistemnya. Pesan error di aplikasi
  menampilkan alasan dari server.
- Link putar PikPak bertanda tangan dan kedaluwarsa. Feed dimuat ulang otomatis saat aplikasi dibuka
  setelah lebih dari 3 jam atau saat sebuah video gagal diputar.
- Kata sandi disimpan terenkripsi di HP. Pakai **Keluar** di pengaturan PikPak untuk menghapusnya.
- Rincian teknis ada di [PIKPAK.md](PIKPAK.md).

---

## Suka dan Koleksi

**Hati = suka.** Ketuk dua kali di video, atau tekan ikon hati di bawah video. Video yang kamu suka
masuk ke koleksi bawaan **Disukai** dan tersimpan di HP. Hati tetap menyala saat kamu membuka aplikasi
lagi. Ketuk dua kali hanya **menambah** suka. Untuk membatalkan, tekan ikon hati.

**Penanda buku = koleksi.** Tekan ikon penanda buku di bawah video, lalu centang koleksi tujuan.
Satu video boleh ada di beberapa koleksi. Tekan **Koleksi baru** untuk membuat koleksi sekaligus
menyimpan video itu ke dalamnya.

**Halaman Koleksi.** Tekan ikon penanda buku di kanan atas layar.

- Ketuk sebuah koleksi untuk melihat isinya, lalu **Putar semua**, atau ketuk satu video untuk
  mulai dari situ.
- Tekan lama video di dalam koleksi untuk mengeluarkannya.
- Tekan lama koleksi buatanmu (atau ikon ⋮) untuk **ubah nama**, **geser urutan**, atau **hapus**.
  "Disukai" tidak bisa diubah namanya atau dihapus.
- Saat memutar koleksi, menu ⋮ di bawah video berisi **Keluarkan dari koleksi**. Video aslinya
  (file di galeri, pesan Discord, file PikPak) tidak pernah ikut terhapus.

Catatan penting:

- Yang disimpan hanya **petunjuk** ke video, bukan link-nya, karena link Discord dan PikPak
  kedaluwarsa. Saat koleksi diputar, aplikasi mencari video itu lagi. Untuk video Discord, token bot
  harus masih terisi dan bot masih punya akses ke channel-nya. Untuk PikPak, kamu harus masih login.
  Video yang sudah dihapus dari sumbernya dilewati.
- Video dari galeri disimpan lewat lokasi filenya. Kalau filenya dipindah atau dihapus, video itu
  tidak bisa diputar lagi.
- Koleksi tersimpan di HP ini saja. Menghapus data aplikasi atau memasang ulang dari nol akan
  menghapusnya.

---

## Mode acak

Di pengaturan Discord dan PikPak ada pilihan **Acak**.

- **Discord**: tiap kali memuat, aplikasi memilih titik acak di seluruh riwayat channel (dari channel
  dibuat sampai sekarang) dan mengambil pesan di sekitar titik itu. Jadi video lama dan baru
  tercampur, bukan hanya yang terbaru.
- **PikPak**: PikPak hanya bisa dibaca halaman demi halaman. Aplikasi menjelajahi sub-folder secara
  acak, terus memperluas "kumpulan" video yang ditemukan sementara kamu menonton, lalu memilih video
  acak dari kumpulan itu. Tiap video tampil paling banyak sekali per putaran.
- Saat Acak aktif, aplikasi **tidak melanjutkan** ke video terakhir yang kamu tonton. Tiap dibuka,
  urutannya baru. Matikan Acak kalau kamu ingin lanjut dari video terakhir.
- Mode galeri HP belum punya pilihan acak.

---

## Mengatasi masalah

| Masalah                              | Yang bisa dicoba                                                                                  |
| :----------------------------------- | :------------------------------------------------------------------------------------------------ |
| Video hitam atau macet (galeri)      | Buka pengaturan (roda gigi) lalu tekan **Refresh Media Bridge**                                   |
| Feed galeri kosong                   | Pastikan izin video diberikan di pengaturan HP, lalu buka ulang aplikasi                          |
| Discord: "Token bot tidak valid"     | Token salah atau sudah di-reset. Salin ulang dari menu **Bot**                                    |
| Discord: "Bot tidak punya akses"     | Bot belum diundang ke server itu, atau channel-nya tertutup untuk bot                             |
| Discord: pesan terbaca kosong        | **Message Content Intent** belum diaktifkan                                                       |
| PikPak: gagal masuk                  | Cek email/kata sandi. Kalau PikPak meminta verifikasi, selesaikan dulu lewat aplikasi PikPak asli |
| Video remote gagal diputar           | Link kedaluwarsa. Tarik ulang feed atau buka ulang aplikasi                                       |
| Semua tombol hilang                  | Itu mode fokus. Tahan layar (kiri/tengah) untuk memunculkannya lagi                               |
| Video di koleksi dilewati            | Pesan/file sumbernya sudah dihapus, atau token Discord / login PikPak belum tersambung            |
| Layar tidak berputar saat Fullscreen | Pastikan video benar-benar landscape. Coba keluar lalu masuk Fullscreen lagi                      |
| Ingin mengosongkan data              | Pengaturan → **Wipe Vault Data**. Video asli di HP tidak ikut terhapus                            |

---

## Membangun APK sendiri

Tidak perlu komputer. GitHub membangunnya untukmu:

1. Setiap kali ada perubahan di cabang `main`, workflow **Build APK**
   (`.github/workflows/build-apk.yml`) berjalan otomatis. Prosesnya sekitar 10 menit.
2. Atau jalankan manual: tab **Actions → Build APK → Run workflow**.
3. Hasilnya muncul di halaman **Releases** sebagai _Pre-release_ `ReelOFF-v<versi>-build<nomor>.apk`.
   Salinan juga tersimpan di **Artifacts** pada halaman run.
4. **Rilis stabil:** naikkan `version` di `app.json`, lalu beri tag yang sama, misalnya
   `git tag -a v1.0.0 -m "ReelOFF 1.0.0"` dan `git push origin v1.0.0`. Workflow membangun APK dan
   menerbitkan rilis **Latest** dengan deskripsi dari `RELEASE_NOTES.md`, lengkap dengan ukuran dan
   SHA-256 APK.

**Sumber Discord bawaan.** Token bot bawaan tidak ada di repo. Simpan di **Settings → Secrets and
variables → Actions → New repository secret** dengan nama `REELOFF_BOT_TOKEN`; saat build, token
ditulis ke bundel dalam bentuk tersamarkan (`scripts/generate-seed.mjs`). Di Pengaturan Discord token bawaan tampil sebagai **Default Token** (tanpa teksnya); ketuk
**Ganti** untuk memakai token sendiri, dan **Pakai Default Token** untuk kembali. Tanpa secret itu,
APK tetap jadi, hanya tanpa token bawaan. Penyamaran bukan enkripsi: siapa pun yang memiliki APK bisa
mengekstrak token dengan usaha cukup, jadi pakai bot dengan izin seminimal mungkin (baca saja).

Pembaruan OTA (`expo-updates`) dimatikan supaya aplikasi tidak tertimpa pembaruan dari proyek aslinya.

---

## Untuk pengembang

Dibangun dengan **Expo SDK 54 / React Native 0.81**, pemutar `expo-video`, dan `pnpm`.

```bash
pnpm install     # pasang dependensi
pnpm start       # jalankan server pengembangan (butuh dev client)
pnpm lint        # cek gaya kode (ESLint)
pnpm format      # rapikan kode (Prettier)
```

Struktur kode utama:

| Berkas                                                                                        | Fungsi                                                                                         |
| :-------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `src/screens/HomeScreen.js`                                                                   | Layar utama, pengaturan, dan pemilihan sumber                                                  |
| `src/components/VideoFeed.js`                                                                 | Daftar vertikal dan perpindahan halaman                                                        |
| `src/components/VideoItem.js`                                                                 | Pemutar: gestur, seek bar, geser-seek, ikon play, Fullscreen                                   |
| `src/utils/playlist.js`                                                                       | Mengenali part dari nama file dan memilih part berikutnya                                      |
| `src/utils/catalog.js`, `catalogStore.js`                                                     | Mesin sinkronisasi katalog (bisa dilanjutkan) dan penyimpanannya                               |
| `src/hooks/useCatalog.js`                                                                     | Menjalankan sinkronisasi di latar dan mengabarkan progresnya                                   |
| `src/utils/catalogIndex.js`                                                                   | Indeks jumlah part tiap video (untuk feed dan chip Playlist)                                   |
| `src/utils/catalogSearch.js`                                                                  | Mesin pencarian di katalog dan penggabungan hasil                                              |
| `src/utils/thumbCache.js`, `thumbPlan.js`                                                     | Cache thumbnail pencarian dan aturan penghapusannya                                            |
| `src/utils/downloadPlan.js`, `downloadEngine.js`, `downloadManager.js`, `downloadSettings.js` | Manajer unduhan: pemotongan blok, mesin multi-koneksi, antrean dan notifikasi, folder dan izin |
| `src/components/DownloadSheet.js`, `ZoomableView.js`, `ZoomPicture.js`, `OriginalButton.js`   | Daftar unduhan, zoom cubit, gambar dua tingkat, tombol HD                                      |
| `src/utils/imageTiers.js`, `originalBridge.js`                                                | Aturan salinan ringan dan asli, dan penghubung tombol HD                                       |
| `src/components/SearchModal.js`                                                               | Layar pencarian                                                                                |
| `src/components/PlaylistModal.js`                                                             | Layar playlist (part video atau hasil pencarian)                                               |
| `src/utils/backup.js`, `backupIO.js`                                                          | Cadangan terenkripsi (.reeloff): enkripsi, ekspor, impor                                       |
| `src/components/FloatingPill.js`                                                              | Deretan tombol sisi kanan (suka, simpan, bagikan, menu)                                        |
| `src/components/TopBar.js`                                                                    | Bilah atas bertab (Koleksi, feed), ikon Fullscreen, pengaturan                                 |
| `src/utils/fullscreenBridge.js`                                                               | Penghubung video aktif ke ikon Fullscreen di bilah atas                                        |
| `src/components/ChannelPicker.js`                                                             | Daftar kecil pemilih channel di keterangan video                                               |
| `src/utils/discord.js`                                                                        | Klien REST Discord dan penerjemah pesan menjadi item feed                                      |
| `src/hooks/useDiscordFeed.js`                                                                 | Status dan pemuatan feed Discord                                                               |
| `src/utils/pikpak.js`                                                                         | Klien PikPak: login, refresh token, daftar file, pemindai folder                               |
| `src/hooks/usePikpakFeed.js`                                                                  | Status dan pemuatan feed PikPak                                                                |
| `src/hooks/useVideos.js`                                                                      | Galeri HP dan penyimpanan mode                                                                 |
| `src/hooks/useCollections.js`                                                                 | Penyimpanan suka dan koleksi (disimpan di HP)                                                  |
| `src/utils/collections.js`                                                                    | Logika koleksi (fungsi murni, mudah dites)                                                     |
| `src/components/CollectionsModal.js`                                                          | Halaman Koleksi: daftar, isi, kelola                                                           |
| `src/components/CollectionFeedModal.js`                                                       | Pemutar koleksi sebagai feed                                                                   |
| `src/components/CollectionSaveSheet.js`                                                       | Lembar "Simpan ke koleksi"                                                                     |

Konvensi commit: satu fitur satu commit, dengan awalan seperti `feat(player):`, `fix(player):`,
`feat(pikpak):`, `ci:`.

---

## Kredit dan catatan

- Dasar aplikasi: [OffReel](https://github.com/elvisthebuilder/OffReel) oleh elvisthebuilder.
  Panduan kontribusi bawaan proyek itu ada di [CONTRIBUTING.md](CONTRIBUTING.md).
- Klien PikPak dibuat mengikuti protokol dari library komunitas
  [`pikpakapi`](https://pypi.org/project/pikpakapi/).
- ReelOFF adalah proyek pribadi dan tidak berafiliasi dengan Discord, PikPak, TikTok, atau OffReel.
- Pakai hanya untuk konten yang memang boleh kamu akses. Patuhi aturan layanan masing-masing.
