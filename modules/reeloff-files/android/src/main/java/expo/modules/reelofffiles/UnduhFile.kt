package expo.modules.reelofffiles

import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.Closeable
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.min

/**
 * Mengunduh satu file ke penyimpanan lewat beberapa sambungan yang masing-masing menulis langsung ke
 * tempatnya di file tujuan, jadi tidak ada potongan yang harus digabung atau disalin.
 *
 * Tiap sambungan memegang satu ruas panjang. Yang selesai lebih dulu membelah ruas terbesar yang tersisa,
 * sehingga semua sambungan sibuk sampai akhir. Ruas yang belum terisi dicatat di [peta], jadi unduhan
 * lanjut dari posisi terakhir walau aplikasi dimatikan. Tidak memakai Android, supaya bisa diuji di JVM.
 */
class UnduhFile(
  private val klien: OkHttpClient,
  private val alamat: String,
  private val file: File,
  private val jumlah: Int,
  private val sediaan: List<Sediaan> = emptyList(),
  /** False selama video yang ditonton masih butuh jaringan: unduhan menyusut ke dua sambungan. */
  private val lega: () -> Boolean = { true },
) : Closeable {
  /** Bagian file yang sudah ada di HP, misalnya dari cache pemutar. */
  class Sediaan(val awal: Long, val panjang: Long, val asal: File)

  private class Ruas(@Volatile var posisi: Long, @Volatile var akhir: Long) {
    var dipegang = false
    val sisa get() = akhir - posisi
  }

  class Ditolak(val kode: Int) : IOException("Gagal mengunduh (HTTP $kode)")

  private val peta = File(file.path + AKHIRAN_PETA)
  private val gembok = Object()
  private val panggilan: MutableSet<Call> = ConcurrentHashMap.newKeySet()
  private val ruas = ArrayList<Ruas>()
  private var total = 0L
  private var aktif = 0
  private var batas = jumlah
  private var galat: IOException? = null
  @Volatile private var tutup = false
  @Volatile private var url = alamat

  /** Menunggu sampai selesai. False bila dihentikan lewat [close]; yang sudah terunduh tetap tersimpan. */
  fun jalankan(kemajuan: (terunduh: Long, total: Long) -> Unit): Boolean {
    file.parentFile?.mkdirs()
    val tujuan = cari() ?: return unduhUtuh(kemajuan)
    url = tujuan.url
    total = tujuan.total
    RandomAccessFile(file, "rw").use { raf ->
      if (!bacaPeta(raf.length())) {
        ruas.clear()
        ruas += Ruas(0, total)
        cekRuang(total)
        raf.setLength(total)
        pakaiSediaan(raf.channel)
      }
      if (tutup) return selesai(raf, false)
      kemajuan(terunduh(), total)
      synchronized(gembok) {
        while (ruas.size < jumlah && belah() != null) Unit
        aktif = jumlah
      }
      fun mulai(i: Int) = Thread({ pekerja(i, raf.channel) }, "reeloff-unduh").apply { isDaemon = true }.start()
      repeat(jumlah) { mulai(it) }
      var simpan = System.nanoTime()
      while (true) {
        val habis = synchronized(gembok) {
          if (aktif > 0) gembok.wait(LAPOR)
          if (aktif == 0 && galat == null && !tutup && ruas.any { it.sisa > 0 }) {
            aktif = 1 // semua pekerja pamit bersamaan karena server sibuk
            mulai(0)
          }
          aktif == 0
        }
        kemajuan(terunduh(), total)
        if (habis) break
        if (System.nanoTime() - simpan > SIMPAN) {
          simpanPeta(raf)
          simpan = System.nanoTime()
        }
      }
      val beres = terunduh() == total
      if (!beres && !tutup) {
        simpanPeta(raf)
        throw galat ?: IOException("Unduhan jaringan tidak lengkap")
      }
      return selesai(raf, beres)
    }
  }

  override fun close() {
    tutup = true
    val batal = panggilan.toList()
    // Dipanggil dari utas JS, sedangkan membatalkan sambungan menyentuh jaringan.
    Thread { batal.forEach { it.cancel() } }.start()
    synchronized(gembok) { gembok.notifyAll() }
  }

  private fun selesai(raf: RandomAccessFile, beres: Boolean): Boolean {
    if (beres) {
      raf.fd.sync()
      peta.delete()
    } else simpanPeta(raf)
    return beres
  }

  // ---------- persiapan ----------

  /** Alamat akhir dan ukuran; null bila server tidak mendukung pengambilan per bagian. */
  private fun cari(): AlamatIa.Tujuan? {
    AlamatIa.ingat(alamat)?.let { return it }
    var coba = 0
    while (true) {
      try {
        minta(alamat, 0, 0) { r ->
          if (r.code == 200) return null
          val ukuran = RENTANG.find(r.header("Content-Range").orEmpty())?.groupValues?.get(2)?.toLong()
          if (r.code != 206 || ukuran == null) throw Ditolak(r.code)
          return AlamatIa.Tujuan(r.request.url.toString(), ukuran).also { AlamatIa.simpan(alamat, it) }
        }
      } catch (e: IOException) {
        if (tutup || ++coba > ULANG || (e as? Ditolak)?.kode in TETAP) throw e
        jeda(coba)
      }
    }
  }

  private fun cekRuang(perlu: Long) {
    if (perlu > (file.absoluteFile.parentFile?.usableSpace ?: return) - CADANGAN) throw IOException("Penyimpanan HP penuh")
  }

  private fun pakaiSediaan(tujuan: FileChannel) {
    if (sediaan.any { it.awal + it.panjang > total }) return // bukan file yang sama
    for (s in sediaan.sortedBy { it.awal }) {
      val r = ruas.last()
      val awal = max(s.awal, r.posisi)
      val akhir = s.awal + s.panjang
      if (tutup || akhir <= awal) continue
      try {
        RandomAccessFile(s.asal, "r").use { asal ->
          if (asal.length() < s.panjang) return@use
          var i = awal
          while (i < akhir) {
            tujuan.position(i)
            val n = asal.channel.transferTo(i - s.awal, akhir - i, tujuan)
            if (n <= 0) throw IOException("Sediaan terpotong")
            i += n
          }
          if (awal == r.posisi) r.posisi = akhir
          else {
            r.akhir = awal
            ruas += Ruas(akhir, total)
          }
        }
      } catch (_: IOException) {
        // dibuang dari cache sementara disalin: unduh saja
      }
    }
    ruas.removeAll { it.sisa <= 0 }
  }

  private fun bacaPeta(panjang: Long): Boolean {
    try {
      val baris = peta.readLines()
      if (panjang != total || baris.first().toLong() != total) return false
      for (b in baris.drop(1)) {
        val (dari, sampai) = b.split(' ').map { it.toLong() }
        if (dari < 0 || sampai > total || dari >= sampai) return false
        ruas += Ruas(dari, sampai)
      }
      return true
    } catch (_: Exception) {
      return false
    }
  }

  private fun simpanPeta(raf: RandomAccessFile) {
    // Posisi dibaca dulu, baru isinya dipastikan tertulis: peta tidak pernah mendahului file.
    val isi = synchronized(gembok) { ruas.filter { it.sisa > 0 }.joinToString("\n") { "${it.posisi} ${it.akhir}" } }
    raf.fd.sync()
    val baru = File(peta.path + "~")
    baru.writeText("$total\n$isi".trim())
    if (!baru.renameTo(peta)) baru.delete()
  }

  private fun terunduh() = synchronized(gembok) { total - ruas.sumOf { max(0, it.sisa) } }

  // ---------- pekerja ----------

  /** Membelah ruas terbesar; null bila sisanya terlalu kecil untuk dibagi. */
  private fun belah(): Ruas? {
    val r = ruas.maxByOrNull { it.sisa } ?: return null
    if (r.sisa < BELAH) return null
    val tengah = r.posisi + r.sisa / 2
    return Ruas(tengah, r.akhir).also {
      r.akhir = tengah
      ruas += it
    }
  }

  private fun ambil(): Ruas? = synchronized(gembok) {
    if (tutup || galat != null || aktif > batas) return null
    (ruas.firstOrNull { !it.dipegang && it.sisa > 0 } ?: belah())?.also { it.dipegang = true }
  }

  private fun pekerja(nomor: Int, tujuan: FileChannel) {
    try {
      while (true) {
        val r = ambil() ?: break
        try {
          isi(r, nomor, tujuan)
        } finally {
          synchronized(gembok) { r.dipegang = false }
        }
      }
    } catch (e: IOException) {
      synchronized(gembok) { if (!tutup && galat == null) galat = e }
      if (!tutup) panggilan.forEach { it.cancel() }
    } finally {
      synchronized(gembok) {
        aktif--
        gembok.notifyAll()
      }
    }
  }

  private fun isi(r: Ruas, nomor: Int, tujuan: FileChannel) {
    var coba = 0
    while (r.sisa > 0) {
      if (tutup || galat != null) return
      val awal = r.posisi
      val alamatIni = url
      try {
        minta(alamatIni, awal, r.akhir - 1) { b ->
          val dari = RENTANG.find(b.header("Content-Range").orEmpty())?.groupValues?.get(1)?.toLong()
          if (b.code != 206 || dari != awal) throw Ditolak(b.code)
          salin(b, r, nomor, tujuan)
        }
      } catch (e: IOException) {
        if (tutup || galat != null) return
        if (r.posisi > awal) coba = 0
        val kode = (e as? Ditolak)?.kode
        if (kode == 429 || kode == 503) {
          // Server kewalahan: sambungan ini berhenti, ruasnya diteruskan yang lain.
          val mundur = synchronized(gembok) {
            batas = max(1, min(batas, aktif) - 1)
            aktif > batas
          }
          if (mundur) return
        } else if (kode != null) {
          url = alamat // server penyimpanannya bisa berganti
          AlamatIa.lupakan(alamat)
        }
        if (++coba > ULANG) throw e
        jeda(coba)
      }
    }
  }

  private fun salin(b: Response, r: Ruas, nomor: Int, tujuan: FileChannel) {
    val masuk = b.body!!.byteStream()
    val penampung = ByteArray(64 * 1024)
    while (r.sisa > 0) {
      while (nomor >= 2 && !tutup && !lega()) Thread.sleep(100)
      val dibaca = masuk.read(penampung)
      if (dibaca < 0) throw IOException("Sambungan jaringan terputus")
      // Ruas hanya dibelah jauh di depan posisi ini, jadi tulisan tidak pernah bertabrakan.
      val n = min(dibaca.toLong(), r.sisa).toInt()
      if (n <= 0) return
      val isi = ByteBuffer.wrap(penampung, 0, n)
      var di = r.posisi
      while (isi.hasRemaining()) di += tujuan.write(isi, di)
      synchronized(gembok) { r.posisi = di }
    }
  }

  private inline fun <T> minta(ke: String, dari: Long, sampai: Long, pakai: (Response) -> T): T {
    val c = klien.newCall(
      Request.Builder().url(ke).header("Range", "bytes=$dari-$sampai")
        .header("Accept-Encoding", "identity").header("User-Agent", AGEN).build(),
    )
    panggilan += c
    try {
      if (tutup) throw IOException("Dihentikan")
      return c.execute().use(pakai)
    } finally {
      panggilan -= c
    }
  }

  private fun jeda(coba: Int) = synchronized(gembok) {
    if (!tutup) gembok.wait(min(8000L, 400L shl coba))
  }

  /** Server tanpa dukungan rentang: satu sambungan, tidak bisa dilanjutkan. */
  private fun unduhUtuh(kemajuan: (Long, Long) -> Unit): Boolean {
    peta.delete()
    val c = klien.newCall(Request.Builder().url(alamat).header("User-Agent", AGEN).build())
    panggilan += c
    try {
      c.execute().use { r ->
        if (!r.isSuccessful) throw Ditolak(r.code)
        val ukuran = r.body!!.contentLength()
        cekRuang(max(0, ukuran))
        var ada = 0L
        var lapor = 0L
        file.outputStream().use { keluar ->
          val masuk = r.body!!.byteStream()
          val penampung = ByteArray(64 * 1024)
          while (true) {
            val n = masuk.read(penampung)
            if (n < 0) break
            keluar.write(penampung, 0, n)
            ada += n
            if (System.nanoTime() - lapor > LAPOR * 1_000_000) {
              lapor = System.nanoTime()
              kemajuan(ada, max(0, ukuran))
            }
          }
        }
        if (ukuran >= 0 && ada != ukuran) throw IOException("Unduhan jaringan tidak lengkap")
        kemajuan(ada, ada)
        return true
      }
    } catch (e: IOException) {
      if (tutup) return false
      throw e
    } finally {
      panggilan -= c
    }
  }

  companion object {
    const val AKHIRAN_PETA = ".peta"
    private const val AGEN = "ReelOFF (Android)"
    private const val BELAH = 768L * 1024
    private const val LAPOR = 250L
    private const val SIMPAN = 4_000_000_000L
    private const val CADANGAN = 100L shl 20
    private const val ULANG = 6
    private val TETAP = setOf(401, 403, 404, 410)
    private val RENTANG = Regex("bytes (\\d+)-\\d+/(\\d+)")

    fun hapus(file: File) {
      file.delete()
      File(file.path + AKHIRAN_PETA).delete()
      File(file.path + "$AKHIRAN_PETA~").delete()
    }
  }
}
