package expo.modules.reelofffiles

import java.io.DataInputStream
import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import kotlin.math.max
import kotlin.math.min

/** Kotak dalam piksel gambar; tepi kanan dan bawah tidak termasuk. */
data class Kotak(val kiri: Int, val atas: Int, val kanan: Int, val bawah: Int) {
  val lebar get() = kanan - kiri
  val tinggi get() = bawah - atas
  fun memuat(k: Kotak) = kiri <= k.kiri && atas <= k.atas && kanan >= k.kanan && bawah >= k.bawah
}

data class Rencana(val kotak: Kotak, val cuplikan: Int)

/** Hitungan untuk menampilkan gambar besar per bagian. Tanpa Android, supaya bisa diuji di JVM. */
object HitungGambar {
  private const val BYTE_PER_PIKSEL = 4

  /**
   * Pengecilan (pangkat dua) yang masih memberi minimal satu piksel gambar per piksel layar.
   * [rasio] = banyak piksel gambar di satu piksel layar; 1 berarti 1:1.
   */
  fun cuplikan(rasio: Double): Int {
    var s = 1
    while (s < 64 && s * 2 <= rasio * 1.001) s *= 2
    return s
  }

  fun byte(k: Kotak, cuplikan: Int) =
    ((k.lebar + cuplikan - 1) / cuplikan).toLong() * ((k.tinggi + cuplikan - 1) / cuplikan) * BYTE_PER_PIKSEL

  /**
   * Bagian yang dibaca: yang terlihat ditambah pinggiran [lebih] (bagian dari ukurannya) di setiap
   * sisi, supaya geser sedikit tidak membaca ulang. Pinggiran mengecil bila melebihi [batasByte]
   * atau [sisiMaks]; bila yang terlihat saja sudah terlalu besar, dikecilkan.
   */
  fun bagian(terlihat: Kotak, w: Int, h: Int, cuplikan: Int, lebih: Double, batasByte: Long, sisiMaks: Int): Rencana {
    var s = cuplikan
    var m = lebih
    while (true) {
      val dx = (terlihat.lebar * m).toInt()
      val dy = (terlihat.tinggi * m).toInt()
      val k = rapat(Kotak(terlihat.kiri - dx, terlihat.atas - dy, terlihat.kanan + dx, terlihat.bawah + dy), w, h, s)
      if (byte(k, s) <= batasByte && max(k.lebar, k.tinggi) / s <= sisiMaks) return Rencana(k, s)
      if (m > 0.05) m /= 2 else if (m > 0.0) m = 0.0 else s *= 2
    }
  }

  /** Di dalam gambar, dan sudutnya kelipatan [s] supaya hasil pengecilan jatuh tepat di tempatnya. */
  private fun rapat(k: Kotak, w: Int, h: Int, s: Int): Kotak {
    val kiri = min(max(0, k.kiri), w - 1) / s * s
    val atas = min(max(0, k.atas), h - 1) / s * s
    return Kotak(kiri, atas, min(w, max(kiri + 1, naik(k.kanan, s))), min(h, max(atas + 1, naik(k.bawah, s))))
  }

  private fun naik(v: Int, s: Int) = (v + s - 1) / s * s

  /**
   * Memori kerja (byte) untuk membaca satu bagian, di luar hasilnya. JPEG biasa, PNG biasa, dan
   * WebP lossy dibaca baris demi baris; sisanya menyimpan seluruh gambar selama dibaca.
   */
  fun memoriKerja(masuk: InputStream, w: Int, h: Int): Long {
    val utuh = w.toLong() * h
    val d = DataInputStream(masuk)
    return try {
      val a = d.readUnsignedShort()
      when (a) {
        0xFFD8 -> (jpegProgresif(d) * utuh).toLong()
        0x8950 -> {
          d.skipFully(26)
          if (d.readUnsignedByte() == 1) utuh * BYTE_PER_PIKSEL else 0
        }
        0x5249 -> if (webpLossless(d)) utuh * BYTE_PER_PIKSEL else 0
        else -> utuh * BYTE_PER_PIKSEL // HEIF, AVIF
      }
    } catch (_: EOFException) {
      0
    } catch (_: IOException) {
      0
    }
  }

  /** Byte koefisien per piksel untuk JPEG progresif; 0 untuk JPEG biasa. */
  private fun jpegProgresif(d: DataInputStream): Double {
    while (true) {
      if (d.readUnsignedByte() != 0xFF) return 0.0
      var tanda = d.readUnsignedByte()
      while (tanda == 0xFF) tanda = d.readUnsignedByte()
      val panjang = d.readUnsignedShort() - 2
      if (tanda in 0xC0..0xCF && tanda != 0xC4 && tanda != 0xC8 && tanda != 0xCC) {
        if (tanda != 0xC2 && tanda != 0xC6 && tanda != 0xCA && tanda != 0xCE) return 0.0
        d.skipFully(5)
        val n = d.readUnsignedByte()
        val faktor = List(n) {
          d.skipFully(1)
          val hv = d.readUnsignedByte()
          d.skipFully(1)
          (hv shr 4) to (hv and 15)
        }
        val terbesar = faktor.maxOf { it.first } * faktor.maxOf { it.second }
        return 2.0 * faktor.sumOf { it.first * it.second } / terbesar
      }
      if (tanda == 0xDA) return 0.0
      d.skipFully(panjang)
    }
  }

  private fun webpLossless(d: DataInputStream): Boolean {
    d.skipFully(10)
    while (true) {
      val jenis = ByteArray(4).also(d::readFully).toString(Charsets.US_ASCII)
      if (jenis == "VP8L") return true
      if (jenis == "VP8 ") return false
      val panjang = Integer.reverseBytes(d.readInt())
      d.skipFully(panjang + (panjang and 1))
    }
  }

  private fun DataInputStream.skipFully(n: Int) {
    var sisa = n
    while (sisa > 0) {
      val lewat = skipBytes(sisa)
      if (lewat <= 0) throw EOFException()
      sisa -= lewat
    }
  }
}
