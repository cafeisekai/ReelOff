package expo.modules.reelofffiles

import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.Closeable
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.min

/**
 * File gambar asli di cache HP. Diunduh lewat beberapa sambungan sekaligus bila [sejajar] > 1, dan
 * unduhan yang terputus dilanjutkan dari byte terakhir. Yang paling lama tidak dibuka dibuang dulu
 * bila melewati batas. Tidak memakai Android, supaya bisa diuji di JVM.
 */
class SimpananGambar(private val folder: File, private val klien: OkHttpClient, private val batas: Long = BATAS) {
  class Unduhan internal constructor() : Closeable {
    @Volatile internal var batal = false
    @Volatile internal var alat: Closeable? = null

    override fun close() {
      batal = true
      alat?.close()
    }
  }

  private val gembok = ConcurrentHashMap<String, Any>()

  private fun namaDari(alamat: String) =
    MessageDigest.getInstance("SHA-1").digest(alamat.toByteArray()).joinToString("") { "%02x".format(it) }

  /** File yang sudah lengkap tersimpan, atau null. */
  fun ada(alamat: String): File? = File(folder, namaDari(alamat)).takeIf { it.isFile }

  fun ambil(
    alamat: String,
    sejajar: Int,
    unduhan: Unduhan = Unduhan(),
    kemajuan: (terunduh: Long, total: Long) -> Unit = { _, _ -> },
  ): File {
    val nama = namaDari(alamat)
    synchronized(gembok.getOrPut(nama) { Any() }) {
      val hasil = File(folder, nama)
      if (hasil.isFile) {
        hasil.setLastModified(System.currentTimeMillis())
        return hasil
      }
      folder.mkdirs()
      val sementara = File(folder, "$nama.part")
      if (sejajar < 2 || !unduhSejajar(alamat, sementara, sejajar, unduhan, kemajuan)) {
        unduhBiasa(alamat, sementara, unduhan, kemajuan)
      }
      if (!sementara.renameTo(hasil)) throw IOException("File tidak bisa disimpan")
      pangkas(hasil)
      return hasil
    }
  }

  private fun unduhSejajar(
    alamat: String, file: File, jumlah: Int, unduhan: Unduhan, kemajuan: (Long, Long) -> Unit,
  ): Boolean {
    for (awal in setOf(file.length(), 0L)) {
      val u = UnduhSejajar(klien, alamat, AGEN, awal, -1, jumlah)
      unduhan.alat = u
      u.use {
        if (it.buka()) {
          salin(it::baca, file, awal, awal + it.sisa, unduhan, kemajuan)
          return true
        }
      }
      file.delete()
    }
    return false
  }

  private fun unduhBiasa(alamat: String, file: File, unduhan: Unduhan, kemajuan: (Long, Long) -> Unit) {
    val minta = Request.Builder().url(alamat).apply { AGEN.forEach { (k, v) -> header(k, v) } }.build()
    val panggil = klien.newCall(minta)
    unduhan.alat = Closeable { panggil.cancel() }
    panggil.execute().use { r ->
      if (!r.isSuccessful) throw IOException("Server menjawab ${r.code}")
      val isi = r.body ?: throw IOException("Jawaban kosong")
      val masuk: InputStream = isi.byteStream()
      salin(masuk::read, file, 0, isi.contentLength(), unduhan, kemajuan)
    }
  }

  private fun salin(
    baca: (ByteArray, Int, Int) -> Int, file: File, awal: Long, total: Long,
    unduhan: Unduhan, kemajuan: (Long, Long) -> Unit,
  ) {
    if (total > 0 && total - awal > folder.usableSpace - SISA) throw IOException("Penyimpanan HP penuh")
    var ada = awal
    var lapor = 0L
    FileOutputStream(file, awal > 0).use { keluar ->
      val penampung = ByteArray(64 * 1024)
      while (true) {
        if (unduhan.batal) throw IOException("Dibatalkan")
        val n = baca(penampung, 0, penampung.size)
        if (n < 0) break
        keluar.write(penampung, 0, n)
        ada += n
        val kini = System.nanoTime() / 1_000_000
        if (kini - lapor > 150) {
          lapor = kini
          kemajuan(ada, total)
        }
      }
    }
    if (total >= 0 && ada != total) throw IOException("Unduhan tidak lengkap")
    kemajuan(ada, ada)
  }

  private fun pangkas(kecuali: File) {
    val isi = folder.listFiles()?.sortedBy { it.lastModified() } ?: return
    var total = isi.sumOf { it.length() }
    val boleh = max(kecuali.length(), min(batas, (folder.usableSpace + total) / 4))
    for (f in isi) {
      if (total <= boleh) return
      if (f == kecuali) continue
      total -= f.length()
      f.delete()
    }
  }

  fun kosongkan() {
    folder.listFiles()?.forEach { it.delete() }
  }

  companion object {
    const val NAMA = "gambar-asli"
    private const val BATAS = 512L shl 20
    private const val SISA = 100L shl 20
    private val AGEN = mapOf("User-Agent" to "ReelOFF (Android)")
  }
}
