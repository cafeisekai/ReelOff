# Uji gambar besar di emulator atau HP

Proyek kecil yang memakai kode Android dari `modules/reeloff-files` untuk memastikan gambar 8K dan
16K benar-benar tampil pada resolusi aslinya: potret layar pada 1:1 dicocokkan piksel demi piksel
dengan filenya. Di GitHub berjalan lewat `.github/workflows/uji-gambar.yml`.

```bash
pip install numpy pillow
python3 buat_gambar.py src/androidTest/assets
bash jalankan.sh
```
