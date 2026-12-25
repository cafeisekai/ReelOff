package expo.modules.reelofffiles

import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.Closeable
import java.io.IOException
import java.io.InterruptedIOException
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min

/**
 * Membaca satu file HTTP lewat beberapa sambungan sekaligus, lalu menyodorkannya berurutan.
 *
 * Internet Archive membatasi kecepatan per sambungan (sekitar 0,1 MB/detik), bukan per pemakai. File dibagi
 * menjadi potongan kecil yang diambil bersamaan. Potongan pertama kecil supaya video cepat mulai, lalu membesar.
 * Kelas ini tidak memakai Android supaya bisa diuji di JVM.
 */
class UnduhSejajar(
  private val klien: OkHttpClient,
  private val alamat: String,
  private val kepala: Map<String, String>,
  private val mulai: Long,
  private val panjang: Long, // -1 = sampai akhir file
  private val jumlah: Int,
) : Closeable {
  private class Potongan(val awal: Long, val ukuran: Int) {
    val isi = ByteArray(ukuran)
    var terisi = 0
  }

  private class Ditolak(kode: Int) : IOException("Server menjawab $kode")

  private val gembok = Object()
  private val jendela = ArrayDeque<Potongan>() // berurutan; yang pertama sedang dibaca pemutar
  private val panggilan = HashSet<Call>()
  private var berikut = mulai
  private var akhir = 0L // eksklusif
  private var nomor = 0
  private var terbaca = 0
  private var aktif = 0
  private var batas = jumlah
  private var galat: IOException? = null
  private var tutup = false
  private var alamatAkhir = alamat

  /** Byte yang akan diberikan, diketahui setelah [buka]. */
  var sisa = 0L
    private set

  /** False bila server tidak mendukung pengambilan per bagian: pakai cara biasa. */
  fun buka(): Boolean {
    val minta = if (panjang < 0) UKURAN_AWAL.toLong() else min(panjang, UKURAN_AWAL.toLong())
    val panggil = catat(permintaan(alamat, mulai, mulai + minta - 1))
    var dipakai = false
    try {
      val r = panggil.execute()
      val total = if (r.code == 206) RENTANG.find(r.header("Content-Range").orEmpty()) else null
      if (total == null || total.groupValues[1].toLong() != mulai) {
        r.close()
        return false
      }
      val ukuranFile = total.groupValues[3].toLong()
      synchronized(gembok) {
        akhir = if (panjang < 0) ukuranFile else min(ukuranFile, mulai + panjang)
        sisa = akhir - mulai
        alamatAkhir = r.request.url.toString()
        val p = Potongan(mulai, min(sisa, total.groupValues[2].toLong() - mulai + 1).toInt())
        jendela.addLast(p)
        berikut = mulai + p.ukuran
        nomor = 1
        aktif = jumlah
        dipakai = true
        utas { kerja(p, r, panggil) }
        repeat(jumlah - 1) { utas { kerja(null, null, null) } }
      }
      return true
    } finally {
      if (!dipakai) lepas(panggil)
    }
  }

  /** Seperti InputStream.read: menunggu sampai ada isi; -1 di akhir. */
  fun baca(tujuan: ByteArray, posisi: Int, banyak: Int): Int {
    if (banyak == 0) return 0
    synchronized(gembok) {
      while (true) {
        if (sisa == 0L) return -1
        val p = jendela.firstOrNull()
        if (p != null && p.terisi > terbaca) {
          val n = min(banyak, p.terisi - terbaca)
          System.arraycopy(p.isi, terbaca, tujuan, posisi, n)
          terbaca += n
          sisa -= n
          if (terbaca == p.ukuran) {
            jendela.removeFirst()
            terbaca = 0
            gembok.notifyAll()
          }
          return n
        }
        galat?.let { throw IOException(it.message, it) }
        if (tutup) throw IOException("Sudah ditutup")
        try {
          gembok.wait()
        } catch (e: InterruptedException) {
          Thread.currentThread().interrupt()
          throw InterruptedIOException()
        }
      }
    }
  }

  override fun close() {
    val batal = synchronized(gembok) {
      tutup = true
      jendela.clear()
      gembok.notifyAll()
      panggilan.toList()
    }
    // Pemutar bisa menutup dari utas utama, sedangkan membatalkan sambungan menyentuh jaringan.
    if (batal.isNotEmpty()) utas { batal.forEach { it.cancel() } }
  }

  // ---------- pekerja ----------

  private fun utas(kerja: () -> Unit) = Thread(kerja, "reeloff-sejajar").apply { isDaemon = true }.start()

  private fun permintaan(url: String, dari: Long, sampai: Long): Call {
    val b = Request.Builder().url(url).header("Range", "bytes=$dari-$sampai").header("Accept-Encoding", "identity")
    kepala.forEach { (k, v) -> b.header(k, v) }
    return klien.newCall(b.build())
  }

  private fun catat(c: Call): Call = synchronized(gembok) {
    if (tutup) throw IOException("Sudah ditutup")
    panggilan += c
    c
  }

  private fun lepas(c: Call) = synchronized(gembok) { panggilan -= c }

  /** Potongan berikutnya, menunggu bila pemutar belum membaca cukup jauh; null bila habis. */
  private fun ambil(): Potongan? = synchronized(gembok) {
    while (true) {
      if (tutup || galat != null || berikut >= akhir || aktif > batas) return null
      if (jendela.size < batas + batas / 2 + 1) break
      gembok.wait()
    }
    val ukuran = min(akhir - berikut, min(UKURAN_MAKS, UKURAN_AWAL shl (nomor / jumlah)).toLong()).toInt()
    nomor++
    Potongan(berikut, ukuran).also {
      jendela.addLast(it)
      berikut += ukuran
    }
  }

  private fun kerja(pertama: Potongan?, balasan: Response?, panggil: Call?) {
    var p = pertama
    var r = balasan
    var c = panggil
    try {
      while (true) {
        val kini = p ?: ambil() ?: break
        unduh(kini, r, c)
        p = null
        r = null
        c = null
      }
    } catch (e: IOException) {
      synchronized(gembok) {
        if (!tutup && galat == null) galat = e
        gembok.notifyAll()
      }
    } catch (_: InterruptedException) {
      // aplikasi menutup utas
    } finally {
      synchronized(gembok) { aktif-- }
    }
  }

  private fun unduh(p: Potongan, balasan: Response?, panggil: Call?) {
    var r = balasan
    var c = panggil
    var coba = 0
    while (true) {
      try {
        if (c == null) {
          val url = synchronized(gembok) { alamatAkhir }
          c = catat(permintaan(url, p.awal + p.terisi, p.awal + p.ukuran - 1))
          r = c.execute()
          val awal = RENTANG.find(r.header("Content-Range").orEmpty())?.groupValues?.get(1)?.toLong()
          if (r.code != 206 || awal != p.awal + p.terisi) throw Ditolak(r.code).also { tanggapi(r!!.code, url) }
        }
        salin(p, r!!)
        return
      } catch (e: IOException) {
        synchronized(gembok) { if (tutup) throw e }
        if (++coba > ULANG) throw e
        synchronized(gembok) { if (!tutup) gembok.wait(TUNDA shl coba) }
      } finally {
        r?.close()
        c?.let(::lepas)
        r = null
        c = null
      }
    }
  }

  private fun salin(p: Potongan, r: Response) {
    val masuk = r.body!!.byteStream()
    val sementara = ByteArray(16 * 1024)
    while (p.terisi < p.ukuran) {
      val n = masuk.read(sementara, 0, min(sementara.size, p.ukuran - p.terisi))
      if (n < 0) throw IOException("Sambungan terputus")
      synchronized(gembok) {
        if (tutup) throw IOException("Sudah ditutup")
        System.arraycopy(sementara, 0, p.isi, p.terisi, n)
        p.terisi += n
        if (p === jendela.firstOrNull()) gembok.notifyAll()
      }
    }
  }

  /** Server kewalahan: kurangi sambungan. Alamat hasil pengalihan basi: kembali ke alamat asal. */
  private fun tanggapi(kode: Int, url: String) = synchronized(gembok) {
    if (kode == 429 || kode == 503) batas = max(1, batas / 2)
    else if (url == alamatAkhir) alamatAkhir = alamat
  }

  companion object {
    const val UKURAN_AWAL = 64 * 1024
    const val UKURAN_MAKS = 512 * 1024
    private const val ULANG = 4
    private const val TUNDA = 200L
    private val RENTANG = Regex("bytes (\\d+)-(\\d+)/(\\d+)")

    /**
     * HTTP/2 menggabungkan semua permintaan ke satu sambungan, padahal yang dibatasi IA justru per sambungan.
     * Sambungan disimpan sebentar supaya geser video dan video berikutnya tidak menyambung dari nol.
     */
    fun klienSejajar(): OkHttpClient = OkHttpClient.Builder()
      .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
      .connectionPool(okhttp3.ConnectionPool(12, 1, TimeUnit.MINUTES))
      .connectTimeout(10, TimeUnit.SECONDS)
      .readTimeout(10, TimeUnit.SECONDS)
      .build()
  }
}
