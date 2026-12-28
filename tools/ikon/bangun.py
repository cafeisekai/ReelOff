#!/usr/bin/env python3
"""Membuat huruf ikon ReelOFF dari SVG Lucide (https://lucide.dev, lisensi ISC).

Pakai: pip install fonttools skia-pathops
       npm pack lucide-static && tar xzf lucide-static-*.tgz
       python3 tools/ikon/bangun.py package/icons

Hasil: assets/ikon/ikon.ttf dan src/ui/ikon.json (nama -> nomor huruf).
Nama yang berakhiran "-isi" adalah versi terisi. Hanya ikon di daftar ini yang masuk.
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import SVGPath

GARIS = """
arrow-down arrow-left arrow-up bell bookmark check chevron-down chevron-right chevron-up circle
circle-arrow-down circle-play clock cloud-download cloud-off cloud-upload contrast database
ellipsis-vertical external-link eye-off file file-text film folder folder-down folder-open
gauge heart house image image-play images info layout-grid list list-video minimize maximize
plus proportions refresh-cw rotate-cw search settings share-2 shield-check signal smartphone sparkles
square-pen trash-2 users x zap lock lock-open volume-x volume-2
""".split()

# Versi terisi: bentuk yang diisi, lalu garis yang dilubangi supaya isinya tetap terbaca.
ISI = {
    "bookmark": (None, []),
    "circle-arrow-down": (["circle"], ["path"]),
    "circle-check": (["circle"], ["path"]),
    "circle-x": (["circle"], ["path"]),
    "heart": (None, []),
    "pause": (None, []),
    "play": (None, []),
    "skip-back": (None, []),
    "skip-forward": (None, []),
    "video": (None, []),
}

# Buatan sendiri di atas kisi Lucide 24x24: (unsur SVG, tebal garis, diisi).
SENDIRI = {
    "ellipsis-isi": [('<circle cx="{}" cy="12" r="2.1"/>'.format(x), 0, True) for x in (4.5, 12, 19.5)],
    "house-isi": [("house:1", 2, True), ("house:0-", 0, True)],
    "settings-isi": [("settings:0", 2, True), ('-<circle cx="12" cy="12" r="3.4"/>', 0, True)],
    "mundur-10": [("rotate-ccw:*", 2, False), ('<path d="M9.4 9.7v5.2"/>', 1.7, False),
                  ('<rect x="12" y="9.7" width="3.1" height="5.2" rx="1.55"/>', 1.7, False)],
    "maju-10": [("rotate-cw:*", 2, False), ('<path d="M9.4 9.7v5.2"/>', 1.7, False),
                ('<rect x="12" y="9.7" width="3.1" height="5.2" rx="1.55"/>', 1.7, False)],
    # Panah "bagikan" pejal, digambar sendiri supaya setebal hati dan pita simpan.
    "bagikan": [('<path d="M13.6 4.3v4.1C6.2 9 2.7 13.4 2.1 19.6c2.8-3.7 6.2-5.3 11.5-5.4v4.1'
                 'c0 .9 1 1.3 1.7.7l7.1-6.5c.5-.5.5-1.2 0-1.7l-7.1-6.5c-.7-.6-1.7-.2-1.7.7z"/>', 0.6, True)],
}

EM = 960
SKALA = EM / 24
TURUN = 120  # bagian em di bawah garis dasar, sama dengan perbandingan huruf ikon biasa


def unsur(folder, nama):
    akar = ET.parse(os.path.join(folder, f"{nama}.svg")).getroot()
    return [ET.tostring(x, encoding="unicode") for x in akar]


def jalur(svg):
    """Unsur SVG menjadi jalur dengan sumbu Y ke atas."""
    out = pathops.Path()
    pen = TransformPen(out.getPen(glyphSet=None), (SKALA, 0, 0, -SKALA, 0, EM - TURUN))
    SVGPath.fromstring(f'<svg xmlns="http://www.w3.org/2000/svg">{svg}</svg>').draw(pen)
    return out


def garis(svg, tebal):
    p = jalur(svg)
    p.stroke(tebal * SKALA, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    p.convertConicsToQuads()
    return p


def isi(svg):
    p = jalur(svg)
    p.convertConicsToQuads()
    return p



def satukan(bagian):
    hasil = bagian[0]
    for b in bagian[1:]:
        hasil = pathops.op(hasil, b, pathops.PathOp.UNION)
    return hasil


def lubangi(p, bagian):
    for b in bagian:
        p = pathops.op(p, b, pathops.PathOp.DIFFERENCE)
    return p


def jenis(svg):
    return re.match(r"<(?:\w+:)?(\w+)", svg)[1]


def terisi(folder, nama, atur):
    penuh, lubang = atur
    semua = unsur(folder, nama)
    badan = [s for s in semua if penuh is None or jenis(s) in penuh]
    lubang = [s for s in semua if jenis(s) in lubang]
    p = satukan([x for s in badan for x in (garis(s, 2), isi(s))])
    return lubangi(p, [garis(s, 2) for s in lubang])


def rakit(folder, bagian):
    tambah, kurang = [], []
    for svg, tebal, diisi in bagian:
        ke = tambah
        if svg.startswith("-"):
            svg, ke = svg[1:], kurang
        if not svg.startswith("<"):
            nama, pilih = svg.split(":")
            if pilih.endswith("-"):
                pilih, ke = pilih[:-1], kurang
            semua = unsur(folder, nama)
            svg = "".join(semua) if pilih == "*" else semua[int(pilih)]
        if tebal:
            ke.append(garis(svg, tebal))
        if diisi:
            ke.append(isi(svg))
    return lubangi(satukan(tambah), kurang)


def main(folder):
    bentuk = {n: satukan([garis(s, 2) for s in unsur(folder, n)]) for n in GARIS}
    bentuk |= {f"{n}-isi": terisi(folder, n, a) for n, a in ISI.items()}
    bentuk |= {n: rakit(folder, b) for n, b in SENDIRI.items()}

    peta = {n: 0xE000 + i for i, n in enumerate(sorted(bentuk))}
    glyf = {".notdef": TTGlyphPen(None).glyph()}
    for n in peta:
        p = pathops.op(bentuk[n], pathops.Path(), pathops.PathOp.UNION, fix_winding=True)
        pen = TTGlyphPen(None)
        p.draw(Cu2QuPen(pen, 0.5, reverse_direction=True))
        glyf[n] = pen.glyph()

    fb = FontBuilder(EM, isTTF=True)
    fb.setupGlyphOrder(list(glyf))
    fb.setupCharacterMap({kode: n for n, kode in peta.items()})
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics({n: (EM, getattr(fb.font["glyf"][n], "xMin", 0)) for n in glyf})
    fb.setupHorizontalHeader(ascent=EM - TURUN, descent=-TURUN)
    fb.setupNameTable({
        "familyName": "ReelOFF Ikon", "styleName": "Regular",
        "copyright": "Lucide Icons and Contributors (ISC); Cole Bemis (MIT)",
    })
    fb.setupOS2(sTypoAscender=EM - TURUN, sTypoDescender=-TURUN, usWinAscent=EM - TURUN, usWinDescent=TURUN)
    fb.setupPost()
    fb.font["head"].created = fb.font["head"].modified = 3_800_000_000  # hasil selalu sama

    akar = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
    fb.font.recalcTimestamp = False
    fb.save(os.path.join(akar, "assets", "ikon", "ikon.ttf"))
    with open(os.path.join(akar, "src", "ui", "ikon.json"), "w") as f:
        f.write(json.dumps(peta, indent=2) + "\n")
    print(len(peta), "ikon")


if __name__ == "__main__":
    main(sys.argv[1])
