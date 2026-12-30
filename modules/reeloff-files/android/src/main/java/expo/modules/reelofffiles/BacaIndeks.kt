package expo.modules.reelofffiles

import okhttp3.OkHttpClient
import java.io.Closeable
import java.io.IOException
import java.io.InterruptedIOException
import java.io.RandomAccessFile
import kotlin.math.min

/**
 * Membaca video yang indeksnya sudah tersimpan: indeks langsung dari HP, sementara isi sesudahnya
 * sudah mulai diambil dari internet. Tidak memakai Android, supaya bisa diuji di JVM.
 */
class BacaIndeks(
  private val klien: OkHttpClient,
  private val alamat: String,
  private val kepala: Map<String, String>,
  private var posisi: Long,
  panjang: Long, // -1 = sampai akhir file
  private val jumlah: Int,
  private val sabar: Long,
  private val gudang: GudangIndeks,
  private val indeks: GudangIndeks.Indeks,
) : Closeable {
  private val sampai = if (panjang < 0) indeks.total else min(indeks.total, posisi + panjang)
  private val berkas = RandomAccessFile(indeks.file, "r")
  private val gembok = Object()
  private var lanjutan: UnduhSejajar? = null
  private var galat: IOException? = null
  private var tutup = false

  val sisa get() = sampai - posisi

  init {
    if (sampai > indeks.akhir) {
      Thread({ sambung() }, "reeloff-lanjutan").apply { isDaemon = true }.start()
    }
  }

  private fun sambung() {
    val dari = indeks.akhir
    val u = UnduhSejajar(klien, alamat, kepala, dari, sampai - dari, jumlah, sabar)
    var salah: IOException? = null
    try {
      if (!u.buka() || u.ukuranFile != indeks.total) {
        // Filenya di server sudah berganti: indeks lama tidak berlaku lagi.
        gudang.hapus(alamat)
        salah = IOException("Indeks tersimpan tidak cocok")
      }
    } catch (e: IOException) {
      salah = e
    }
    val buang = synchronized(gembok) {
      if (salah == null && !tutup) lanjutan = u
      galat = salah
      gembok.notifyAll()
      lanjutan == null
    }
    if (buang) u.close()
  }

  fun baca(tujuan: ByteArray, mulai: Int, banyak: Int): Int {
    if (banyak == 0) return 0
    if (sisa <= 0) return -1
    if (posisi < indeks.akhir) {
      berkas.seek(GudangIndeks.KEPALA + posisi)
      val n = berkas.read(tujuan, mulai, min(banyak.toLong(), min(indeks.akhir, sampai) - posisi).toInt())
      if (n <= 0) throw IOException("Indeks tersimpan terpotong")
      posisi += n
      return n
    }
    val u = synchronized(gembok) {
      while (lanjutan == null) {
        galat?.let { throw IOException(it.message, it) }
        if (tutup) throw IOException("Sudah ditutup")
        try {
          gembok.wait()
        } catch (_: InterruptedException) {
          Thread.currentThread().interrupt()
          throw InterruptedIOException()
        }
      }
      lanjutan!!
    }
    val n = u.baca(tujuan, mulai, banyak)
    if (n > 0) posisi += n
    return n
  }

  override fun close() {
    val u = synchronized(gembok) {
      tutup = true
      gembok.notifyAll()
      lanjutan
    }
    u?.close()
    berkas.close()
  }
}
