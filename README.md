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
- **Tiga sumber video**: galeri HP, channel Discord, dan akun PikPak.
- **Seek bar pintar**: saat video diputar hanya berupa garis tipis. Saat dijeda, bar membesar,
  menampilkan waktu, dan pindah ke atas panel tombol sehingga mudah disentuh.
- **Geser kiri/kanan untuk maju-mundur**: usap horizontal di layar, dan tampil pratinjau `+12s`/`−8s`.
- **Tombol Fullscreen** untuk video landscape: layar diputar otomatis ke mode miring, dan semua
  gestur tetap berfungsi.
- **Ikon play modern** saat video dijeda.
- **Aman untuk privasi**: token bot Discord dan kata sandi PikPak disimpan terenkripsi di HP, tidak
  dikirim ke server lain selain layanan aslinya.

### Gestur

| Gestur                            | Fungsi                                                      |
| :-------------------------------- | :---------------------------------------------------------- |
| Geser atas / bawah                | Video berikutnya / sebelumnya                               |
| Geser **kiri / kanan**            | Mundur / maju. Satu usapan selebar layar sekitar 90 detik   |
| Ketuk sekali                      | Jeda / lanjut                                               |
| Ketuk dua kali                    | Suka (getar + animasi hati)                                 |
| Tahan (kiri/tengah)               | Jeda dan sembunyikan semua tampilan. Lepas untuk lanjut     |
| Tahan (sisi kanan)                | Percepat putar selama ditahan                               |
| Seek bar (saat dijeda)            | Sentuh atau seret untuk melompat ke posisi tertentu         |
| Tombol **Fullscreen**             | Putar layar ke landscape (muncul hanya di video landscape)  |
| Tombol **Keluar** (di Fullscreen) | Kembali ke mode potret. Tombol Kembali di HP juga berfungsi |
| Ikon roda gigi (kanan atas)       | Pengaturan sumber video, rasio tampilan, dan kecepatan      |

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
   (repo ini privat, jadi kamu harus masuk ke GitHub dengan akun pemiliknya).
2. Pilih rilis paling atas, lalu unduh file **`ReelOFF-v….apk`** dari bagian **Assets**.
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
- Bisa memakai beberapa channel sekaligus, dengan tombol pilihan **Semua / #channel** di atas feed.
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
| Layar tidak berputar saat Fullscreen | Pastikan video benar-benar landscape. Coba keluar lalu masuk Fullscreen lagi                      |
| Ingin mengosongkan data              | Pengaturan → **Wipe Vault Data**. Video asli di HP tidak ikut terhapus                            |

---

## Membangun APK sendiri

Tidak perlu komputer. GitHub membangunnya untukmu:

1. Setiap kali ada perubahan di cabang `main`, workflow **Build APK**
   (`.github/workflows/build-apk.yml`) berjalan otomatis. Prosesnya sekitar 10 menit.
2. Atau jalankan manual: tab **Actions → Build APK → Run workflow**.
3. Hasilnya muncul di halaman **Releases** sebagai `ReelOFF-v<versi>-build<nomor>.apk`.
   Salinan juga tersimpan di **Artifacts** pada halaman run.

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

| Berkas                           | Fungsi                                                           |
| :------------------------------- | :--------------------------------------------------------------- |
| `src/screens/HomeScreen.js`      | Layar utama, pengaturan, dan pemilihan sumber                    |
| `src/components/VideoFeed.js`    | Daftar vertikal dan perpindahan halaman                          |
| `src/components/VideoItem.js`    | Pemutar: gestur, seek bar, geser-seek, ikon play, Fullscreen     |
| `src/components/FloatingPill.js` | Panel tombol bawah (suka, bagikan, menu)                         |
| `src/utils/discord.js`           | Klien REST Discord dan penerjemah pesan menjadi item feed        |
| `src/hooks/useDiscordFeed.js`    | Status dan pemuatan feed Discord                                 |
| `src/utils/pikpak.js`            | Klien PikPak: login, refresh token, daftar file, pemindai folder |
| `src/hooks/usePikpakFeed.js`     | Status dan pemuatan feed PikPak                                  |
| `src/hooks/useVideos.js`         | Galeri HP dan penyimpanan mode                                   |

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
