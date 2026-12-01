# OffReel Discord: putar media channel Discord ala TikTok

Mod OffReel ini menambahkan sumber feed ketiga, yaitu **Channel Discord**, di samping galeri HP.
Video, GIF (Tenor/Giphy), dan gambar dari satu atau beberapa channel diputar sebagai feed vertikal.
Caption menampilkan pengirim dan isi pesan.

## Fitur

- Feed tanpa ujung: pesan lama dimuat otomatis saat kamu mendekati akhir feed
- Mendukung lampiran video/gambar, embed GIF, dan pesan yang di-_forward_
- Banyak channel sekaligus, dengan chip **Semua / #channel** di atas feed
- Urutan acak atau urut dari postingan terbaru
- Menu ⋮: **Simpan ke Galeri**, **Buka di Discord**, **Sembunyikan dari Feed**
- Link CDN Discord kedaluwarsa sekitar 24 jam. Feed dimuat ulang otomatis kalau aplikasi dibuka lagi setelah lebih dari 6 jam, atau kalau sebuah video gagal diputar
- Token bot disimpan terenkripsi (expo-secure-store) dan hanya ada di HP

## 1. Buat bot (sekali saja)

1. Buka https://discord.com/developers/applications → **New Application** → beri nama (misalnya `ReelViewer`).
2. Menu **Bot**:
   - Klik **Reset Token** lalu salin token-nya. Simpan baik-baik dan jangan dibagikan.
   - Aktifkan **Message Content Intent**. Tanpa ini, lampiran pesan terbaca kosong.
   - Biarkan **Public Bot** tetap ON supaya admin server lain bisa mengundangnya.
3. Menu **General Information**: salin **Application ID**.

## 2. Undang bot ke server

Bot hanya bisa diundang oleh orang yang punya izin _Manage Server_ di server itu. Kirim link ini ke
admin servernya (ganti `APP_ID` dengan Application ID kamu):

```
https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=66560
```

`66560` artinya bot hanya meminta **View Channel + Read Message History**. Bot tidak bisa mengirim
pesan, menghapus apa pun, atau mengubah server. Admin juga bisa membatasi bot agar hanya bisa
melihat channel tertentu.

## 3. Hubungkan di aplikasi

1. Di Discord: **Settings → Advanced → Developer Mode ON**.
2. Tekan lama channel yang diinginkan, lalu pilih **Copy Channel ID** (atau **Copy Link**).
3. Di OffReel Discord: layar awal → **Putar dari Channel Discord** (atau ⚙ → **Channel Discord**).
4. Tempel token bot, tempel Channel ID/link lalu tekan ＋, kemudian **Simpan & Putar**.

## Masalah umum

| Pesan                           | Penyebab                                                     |
| ------------------------------- | ------------------------------------------------------------ |
| Token bot tidak valid           | Token salah atau sudah di-reset. Salin ulang dari menu Bot   |
| Bot tidak punya akses           | Bot belum diundang, atau channel-nya tertutup untuk role bot |
| Channel tidak ditemukan         | ID salah, atau bot belum ada di server itu                   |
| Pesan di channel terbaca kosong | Message Content Intent belum diaktifkan                      |

## Build APK

Workflow `.github/workflows/build-apk.yml` mem-build APK arm64 setiap ada push ke `main`, lalu
menerbitkannya di halaman **Releases** repo. Kamu juga bisa menjalankannya manual dari tab
**Actions → Build APK → Run workflow**.

Paket aplikasinya `com.elvisthebuilder.offreel.discord`, jadi bisa terpasang berdampingan dengan
OffReel asli. Update OTA (expo-updates) dimatikan supaya mod tidak tertimpa update dari pembuat aslinya.
