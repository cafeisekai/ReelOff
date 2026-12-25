# Panduan kontribusi ReelOFF

Terima kasih sudah mau ikut membantu ReelOFF. Baca panduan ini dulu supaya prosesnya lancar.

## Sebelum mulai

- **Laporkan masalah** lewat tab Issues. Cari dulu, siapa tahu sudah ada.
- Sertakan: tipe HP, versi Android, versi ReelOFF, dan langkah untuk mengulang masalahnya.
- **Usul fitur** juga lewat Issues. Jelaskan masalah yang mau diselesaikan, bukan hanya solusinya.
- Jaga agar perubahan kecil dan fokus. Perubahan kecil lebih cepat ditinjau.

Perhatian: repo ini **publik**. Jangan pernah memasukkan hal berikut:

- kunci, token, kata sandi, atau kunci tanda tangan
- alamat IP server
- tangkapan layar pribadi
- nama media sungguhan (pakai nama contoh seperti `contoh-1.mp4`)
- ikon, logo, atau tombol milik TikTok. Pakai ikon [Lucide](https://lucide.dev) lewat `tools/ikon/bangun.py`.

## Menyiapkan lingkungan

Yang dibutuhkan:

| Alat                                               | Versi         |
| :------------------------------------------------- | :------------ |
| Node.js                                            | 22            |
| pnpm                                               | 10            |
| Android Studio (untuk mencoba di HP atau emulator) | Versi terbaru |

Langkah dasarnya:

```bash
# 1. Ambil kode
git clone https://github.com/cafeisekai/ReelOff.git
cd ReelOff

# 2. Pindah ke cabang pengembangan 3.0
git checkout v3

# 3. Pasang dependensi
pnpm install

# 4. Cek gaya kode
pnpm lint
```

Cara membangun APK dijelaskan di [README](README.md#membangun-sendiri).

## Aturan kode

- **Ikuti aturan ESLint dan Prettier.** Jalankan `pnpm format` lalu `pnpm lint` sebelum commit.
  `pnpm lint` harus lulus tanpa error.
- **Warna, ukuran, dan font** hanya diambil dari `src/ui/tokens.js`. Jangan menulis kode warna
  langsung di komponen.
- **Teks layar** memakai komponen `Txt` dan berbahasa Indonesia yang singkat dan sederhana.
- **Logika** seperti saring, urut, versi, dan jam ditulis sebagai fungsi murni, lalu diuji dengan Node.
- **Notifikasi singkat (toast)** hanya dipanggil lewat `src/ui/toast.js`. `ToastAndroid` tidak boleh dipanggil langsung dari komponen.
- **Jangan ubah `assets/icon.png` dan `assets/adaptive-icon.png`**. Build APK Admin mengambil keduanya dari sana.
- **Jangan menambah pustaka baru** tanpa diskusi di Issues.

## Pesan commit

Pakai format Conventional Commits:

```
<jenis>(<cakupan>): <deskripsi singkat>
```

| Jenis      | Kapan dipakai                          |
| :--------- | :------------------------------------- |
| `feat`     | Fitur baru yang terlihat pengguna      |
| `fix`      | Perbaikan bug                          |
| `refactor` | Merapikan kode tanpa mengubah perilaku |
| `chore`    | Konfigurasi, alat, atau dependensi     |
| `docs`     | Hanya dokumen                          |
| `style`    | Format saja, tanpa perubahan logika    |
| `perf`     | Membuat lebih cepat atau lebih ringan  |

Contoh:

```
feat(feed): tampilkan dot merah saat ada suka baru
fix(unduhan): perbaiki nama file saat disimpan ke galeri
docs(readme): tambahkan langkah pindah dari 2.0
```

## Mengirim perubahan

1. Buat cabang baru dari `v3`, misalnya `fix/nama-perbaikan`.
2. Buat perubahan. Usahakan satu fitur atau satu perbaikan per commit.
3. Jalankan `pnpm format` dan `pnpm lint`. Keduanya harus lulus.
4. Uji di HP Android sungguhan. Emulator tidak selalu menampilkan izin media dengan benar.
5. Buka Pull Request ke cabang `v3`. Isi:
   - judul yang mengikuti format commit di atas
   - apa yang berubah dan kenapa
   - tangkapan layar atau rekaman untuk perubahan tampilan (tanpa data pribadi)
6. Tanggapi masukan, lalu jaga cabang tetap sinkron dengan `v3`.

Pull Request yang tidak lulus `pnpm lint` tidak akan ditinjau.

## Struktur kode

Peta folder lengkap, alur data, dan cara merilis ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).

## Kredit

ReelOFF adalah turunan dari OffReel. Kredit dan keterangan lisensi ada di
[README](README.md#kredit-dan-lisensi). Jangan menghapus kredit itu.
