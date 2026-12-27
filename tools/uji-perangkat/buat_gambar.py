#!/usr/bin/env python3
"""Gambar uji 8K dan 16K untuk uji perangkat. Pakai: python3 buat_gambar.py <folder>

Pada "pola", warna tiap piksel menyatakan letaknya, jadi potret layar pada 1:1 bisa dicocokkan
piksel demi piksel dengan filenya. "foto" berisi derau halus supaya waktu bacanya seperti foto.
"""
import os
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def pola(w, h):
    x = np.arange(w, dtype=np.uint32)[None, :]
    y = np.arange(h, dtype=np.uint32)[:, None]
    a = np.empty((h, w, 3), np.uint8)
    a[..., 0] = x & 255
    a[..., 1] = y & 255
    a[..., 2] = ((x >> 8) * 7 + (y >> 8) * 13) & 255
    return Image.fromarray(a)


def foto(w, h):
    r = np.random.default_rng(1)
    kecil = Image.fromarray(r.integers(40, 215, (h // 64, w // 64, 3), np.uint8))
    a = np.asarray(kecil.resize((w, h), Image.BICUBIC)).astype(np.int16)
    petak = r.integers(-12, 13, (1024, 1024, 1), np.int16)
    a += np.tile(petak, (h // 1024 + 1, w // 1024 + 1, 1))[:h, :w]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


simpan = lambda im, nama, **k: im.save(os.path.join(out, nama), **k)

p = pola(16384, 16384)
simpan(p, "pola16k.png", compress_level=1)
simpan(p.crop((0, 0, 4320, 7680)), "pola8k.png", compress_level=1)
del p
f = foto(16384, 10240)
simpan(f, "foto16k.jpg", quality=88)
simpan(f, "foto16k-progresif.jpg", quality=88, progressive=True)
k = f.crop((0, 0, 7680, 4320))
simpan(k, "foto8k.jpg", quality=90)
simpan(k, "foto8k-progresif.jpg", quality=90, progressive=True)
simpan(k, "foto8k.png", compress_level=6)
simpan(k, "foto8k.webp", quality=85, method=0)
del f, k

# Setengah transparan: menumpuk dua lapis akan terlihat lebih terang.
simpan(Image.new("RGBA", (4096, 4096), (255, 255, 255, 128)), "transparan.png")

# Empat warna di sudut, untuk kedelapan arah EXIF. Yang benar selalu merah, hijau, biru, kuning.
q = Image.new("RGB", (3000, 2000))
for i, c in enumerate([(255, 0, 0), (0, 255, 0), (0, 0, 255), (255, 255, 0)]):
    q.paste(c, (i % 2 * 1500, i // 2 * 1000, i % 2 * 1500 + 1500, i // 2 * 1000 + 1000))
T = Image.Transpose
balik = {1: None, 2: T.FLIP_LEFT_RIGHT, 3: T.ROTATE_180, 4: T.FLIP_TOP_BOTTOM, 5: T.TRANSPOSE,
         6: T.ROTATE_90, 7: T.TRANSVERSE, 8: T.ROTATE_270}
for arah, cara in balik.items():
    e = Image.Exif()
    e[274] = arah
    simpan(q if cara is None else q.transpose(cara), f"arah{arah}.jpg", quality=95, exif=e)
