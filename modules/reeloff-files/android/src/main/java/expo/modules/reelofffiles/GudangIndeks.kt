package expo.modules.reelofffiles

import java.io.Closeable
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest

/**
 * Indeks (`moov`) video, disimpan terpisah dari cache pemutar supaya tidak ikut terbuang saat satu
 * video panjang memenuhi cache itu. Isinya: ukuran file video (8 byte), lalu byte pertama video
 * sampai akhir indeksnya. Tidak memakai Android, supaya bisa diuji di JVM.
 */
class GudangIndeks(private val folder: File, private val batas: Long = 200L shl 20) {
  class Indeks(val file: File, val total: Long, val akhir: Long)

  private fun tempat(alamat: String) = File(
    folder,
    MessageDigest.getInstance("SHA-1").digest(alamat.toByteArray()).joinToString("") { "%02x".format(it) },
  )

  fun ada(alamat: String): Indeks? {
    val f = tempat(alamat)
    if (f.length() <= KEPALA) return null
    return try {
      val total = DataInputStream(f.inputStream()).use { it.readLong() }
      val akhir = f.length() - KEPALA
      if (total <= akhir) return null
      f.setLastModified(System.currentTimeMillis())
      Indeks(f, total, akhir)
    } catch (_: IOException) {
      null
    }
  }

  /** Menampung isi berurutan mulai byte 0; baru tersimpan bila [akhir] byte sudah lengkap. */
  inner class Penulis(private val alamat: String, total: Long, private val akhir: Long) : Closeable {
    private val sementara = File(tempat(alamat).path + ".baru")
    private val keluar = run {
      folder.mkdirs()
      DataOutputStream(sementara.outputStream().buffered()).apply { writeLong(total) }
    }
    private var ada = 0L

    fun tulis(isi: ByteArray, banyak: Int) {
      val n = minOf(banyak.toLong(), akhir - ada).toInt()
      if (n <= 0) return
      keluar.write(isi, 0, n)
      ada += n
    }

    override fun close() {
      keluar.close()
      if (ada != akhir || !sementara.renameTo(tempat(alamat))) sementara.delete()
      rapikan()
    }
  }

  fun hapus(alamat: String) {
    tempat(alamat).delete()
  }

  fun kosongkan() {
    folder.deleteRecursively()
  }

  private fun rapikan() {
    val semua = folder.listFiles().orEmpty().sortedByDescending { it.lastModified() }
    var jumlah = 0L
    for (f in semua) {
      jumlah += f.length()
      if (jumlah > batas) f.delete()
    }
  }

  companion object {
    const val KEPALA = 8L
  }
}
