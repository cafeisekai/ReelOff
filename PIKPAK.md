# PikPak sebagai sumber feed

Mode **PikPak** memutar video dari akun PikPak-mu sebagai feed vertikal.

1. Layar awal → **Putar dari PikPak** (atau ⚙ → **PikPak**).
2. Masuk dengan email/nomor HP + password PikPak. Kredensial disimpan terenkripsi (SecureStore) di HP.
3. **Folder sumber** → pilih folder (default: semua file). Opsi: termasuk subfolder, urutan acak.
4. **Simpan & Putar**.

## Catatan teknis

- PikPak tidak punya API publik. Klien di `src/utils/pikpak.js` adalah port dari protokol library
  komunitas `pikpakapi` (captcha handshake + signin + refresh token + list file). Tanda tangan captcha
  diverifikasi identik dengan implementasi Python rujukan.
- Link putar adalah link bertanda tangan yang kedaluwarsa. Feed dimuat ulang otomatis kalau aplikasi dibuka
  lagi setelah >3 jam atau saat sebuah video gagal diputar.
- Bisa rusak kapan saja kalau PikPak mengubah backend-nya, atau meminta captcha manual. Pesan error di
  aplikasi memuat deskripsi asli dari server.
