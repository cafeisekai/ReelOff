package expo.modules.reelofffiles

/** Letak indeks (`moov`) di awal file MP4. Tidak memakai Android, supaya bisa diuji di JVM. */
object IndeksVideo {
  private const val WAJAR = 24L shl 20

  /** Byte pertama sesudah indeks; 0 bila indeksnya tidak di depan atau bukan MP4. */
  fun akhir(kepala: ByteArray, panjang: Int): Long {
    var di = 0L
    while (di + 16 <= panjang) {
      val i = di.toInt()
      var ukuran = angka(kepala, i, 4)
      val jenis = String(kepala, i + 4, 4, Charsets.ISO_8859_1)
      if (ukuran == 1L) ukuran = angka(kepala, i + 8, 8)
      if (ukuran < 8) return 0
      if (jenis == "moov") return if (di + ukuran <= WAJAR) di + ukuran else 0
      if (jenis == "mdat") return 0
      di += ukuran
    }
    return 0
  }

  private fun angka(isi: ByteArray, dari: Int, banyak: Int): Long {
    var n = 0L
    for (i in dari until dari + banyak) n = (n shl 8) or (isi[i].toLong() and 0xff)
    return n
  }
}
