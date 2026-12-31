# Arsitektur ReelOFF

Dokumen ini menjelaskan isi repo, cara data mengalir, dan cara merilis. Ditulis untuk orang yang
baru membaca kode.

## Gambaran

ReelOFF adalah aplikasi Android yang dibuat dengan Expo 54 dan React Native 0.81, ditulis dalam
JavaScript (tanpa TypeScript). Aplikasi ini bicara dengan tiga hal:

- **Server ReelOFF** (Worker dan D1 di `api.cafeisekai.stream`). Repo-nya terpisah dan privat. Aplikasi
  hanya membaca data dari sana lewat satu pintu: `GET /v1/sync`. Bila server mewajibkannya, kunci
  koleksi milik pemakai ikut dikirim ke sana (dan ke `/v1/viewer` untuk mengujinya), tidak ke alamat
  lain.
- **Folder di HP.** Tab Lokal membaca daftar video dan gambar lewat modul Android sendiri di
  `modules/reeloff-files/`.
- **Penyimpanan di HP.** Suka, koleksi, riwayat, dan pengaturan disimpan di HP. Tidak ada akun.

Repo terkait (keduanya privat): `reeloff-server` (Worker, D1, dan mesin VPS) dan `reeloff-admin`
(APK Admin, untuk mengunggah foto kreator).

## Peta folder

| Folder                    | Isi                                                                                                                |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| `App.js`, `index.js`      | Titik masuk: font, penyimpanan setelan, tema, data, lalu kerangka aplikasi                                         |
| `src/ui/`                 | Token warna, ukuran, dan font (`tokens.js`), tema, teks `Txt`, ikon, `MediaGrid`, lembar bawah, titik merah, toast |
| `src/shell/`              | `AppShell`, navigasi bawah, tumpukan layar, tombol Kembali (`navState.js` = logikanya)                             |
| `src/features/feed/`      | Beranda, bilah atas, tombol kanan, keterangan, pemutar, gestur, seek, pemutar di atas layar lain                   |
| `src/features/search/`    | Layar Pencarian dan saringan label                                                                                 |
| `src/features/library/`   | Disukai, Koleksi, Kreator, Riwayat                                                                                 |
| `src/features/local/`     | Tab Lokal, pilihan folder, penyiap layar buram                                                                     |
| `src/features/downloads/` | Layar Unduhan dan mesin unduhan                                                                                    |
| `src/features/settings/`  | Pengaturan, cache, lisensi                                                                                         |
| `src/features/update/`    | Cek dan pasang pembaruan, layar Yang baru (`catatan.js`)                                                           |
| `src/data/`               | Sinkron server, pencarian, koleksi, riwayat, setelan (`prefs.js`), cadangan, bentuk item (`items.js`)              |
| `modules/reeloff-files/`  | Modul Android: baca MediaStore, ukuran folder, pasang APK, layar buram, bagikan file                               |
| `tools/uji/`              | Uji logika dengan Node (`pnpm test`)                                                                               |
| `tools/ui-test/`          | Data tiruan dan pemotret tampilan tanpa HP (`tools/ui-test/jalankan.sh`)                                           |
| `docs/`                   | Dokumen dan catatan rilis                                                                                          |

Aturan penting: semua warna, ukuran, dan font berasal dari `src/ui/tokens.js`. Komponen tidak
menulis kode warna sendiri.

## Alur data

1. **Buka aplikasi.** Aplikasi meminta `GET /v1/sync` ke server (sekali per buka). Hasilnya disimpan
   di HP, lalu dipakai untuk feed.
2. **Pencarian dan saringan** dihitung di HP dari data yang sudah tersinkron. Tidak ada permintaan
   tambahan ke server.
3. **Video diputar langsung dari sumbernya.** Video tidak lewat Worker atau VPS. Ini batasan dari PRD.
4. **Tab Lokal** membaca daftar media lewat MediaStore (modul Android). Daftar dibaca ulang saat
   aplikasi kembali aktif.
5. **Suka, koleksi, riwayat, dan pengaturan** disimpan di HP. Contoh kunci penyimpanan: koleksi
   memakai `@reeloff_collections_v1`, dan daftar kunci setelan ada di `src/data/prefs.js`.
6. **Foto kreator.** APK Admin mengunggah gambar kecil 256 × 256 ke server. ReelOFF membacanya lewat
   Worker dengan cache setahun. VPS tidak terlibat.
7. **Cadangan.** File `.reeloff` berisi koleksi dan pengaturan. Riwayat tidak ikut. Formatnya
   dienkripsi dengan AES-256-GCM dan diawali kode `RLOFF1`.
8. **Pembaruan dalam aplikasi.** Aplikasi membaca `latest.json` dari GitHub Releases, mengunduh APK,
   memeriksa SHA-256, nama paket, versi, dan tanda tangan, lalu memasangnya.
   APK disimpan sampai versi baru terbukti terpasang (`alur.js`), lalu dibuang oleh
   `SudahDiperbarui.kt`.

Logika seperti saring, urutkan, versi, dan jam ditulis sebagai fungsi murni. Fungsi itu diuji dengan
Node, misalnya lewat `pnpm test` (berkasnya di `tools/uji/`).

## Cara merilis

Versi di `app.json` dipakai untuk tiap rilis. `versionCode` dihitung dengan rumus
`utama × 10000 + minor × 100 + tambalan`. Contoh: 3.0.0 menjadi 30000.

Pra-rilis uji memakai `3.0.0-uji` dengan versionCode `29999`.

| Kejadian                                          | Hasil                                        |
| :------------------------------------------------ | :------------------------------------------- |
| Push ke cabang v3 atau dev                        | APK menimpa satu pra-rilis tetap bertag uji  |
| Push ke main, versi di app.json belum punya rilis | Buat tag, rilis stabil, APK, dan latest.json |
| Push ke main, versi sudah dirilis                 | Uji saja, tanpa rilis                        |

Pemicu tag `v*` sudah dihapus dari workflow. Membuat tag saja tidak lagi menerbitkan rilis.

Langkah merilis versi stabil:

1. Naikkan `version` dan `versionCode` di `app.json`, tulis `docs/rilis/v<versi>.md` (dengan bagian
   `## Yang baru`) dan `src/features/update/catatan.js`.
2. Gabungkan perubahan ke `main`.
3. Tunggu workflow selesai, lalu cek rilis dan `latest.json`.
4. Unduh APK, lalu cocokkan SHA-256 dan nama paketnya.

Catatan rilis untuk tiap versi disimpan di [docs/rilis](rilis/). Riwayat perubahan ada di
[CHANGELOG](../CHANGELOG.md).
