package expo.modules.reelofffiles

import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.Closeable
import java.io.IOException
import java.io.InterruptedIOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min

/**
 * Alamat akhir dan ukuran file yang sudah pernah dibuka. archive.org selalu mengalihkan ke server
 * penyimpanannya, dan pengalihan itu makan 0,4 sampai 1,5 detik setiap kali file dibuka atau digeser.
 */
object AlamatIa {
  class Tujuan(val url: String, val total: Long) {
    val waktu = System.nanoTime()
  }

  private const val UMUR = 15 * 60 * 1_000_000_000L
  private val isi = ConcurrentHashMap<String, Tujuan>()

  fun ingat(alamat: String): Tujuan? = isi[alamat]?.takeIf { System.nanoTime() - it.waktu < UMUR }

  fun simpan(alamat: String, tujuan: Tujuan) {
    if (isi.size > 200) isi.clear()
    isi[alamat] = tujuan
  }

  fun lupakan(alamat: String) {
    isi.remove(alamat)
  }
}

/**
 * Membaca satu file HTTP lewat beberapa sambungan sekaligus, lalu menyodorkannya berurutan.
 *
 * Internet Archive membatasi kecepatan per sambungan (sekitar 0,1 MB/detik), bukan per pemakai. File dibagi
 * menjadi potongan yang diambil bersamaan. Potongan pertama kecil supaya video cepat mulai, lalu membesar supaya
 * jeda antarpermintaan tidak terasa. Bila pemutar menunggu potongan yang lambat atau macet, sambungan yang
 * menganggur mengambil alih sisanya.
 * Kelas ini tidak memakai Android supaya bisa diuji di JVM.
 */
class UnduhSejajar(
  private val klien: OkHttpClient,
  private val alamat: String,
  private val kepala: Map<String, String>,
  private val mulai: Long,
  private val panjang: Long, // -1 = sampai akhir file
  private val jumlah: Int,
  /** Selama ini (ms) gangguan jaringan ditunggu dan dicoba terus, bukan dilaporkan gagal. */
  private val sabar: Long = 0,
) : Closeable {
  private class Potongan(val awal: Long, ukuran: Int) {
    val isi = ByteArray(ukuran)
    @Volatile var ukuran = ukuran // mengecil bila sisanya diambil alih
    @Volatile var terisi = 0
    @Volatile var gerak = System.nanoTime() // kapan terakhir bertambah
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
  private var haus = true // pemutar sedang menunggu isi
  @Volatile private var maju = System.nanoTime() // kapan terakhir ada isi yang datang
  private var laju = 0.0 // byte per detik satu sambungan

  /** Byte yang akan diberikan, diketahui setelah [buka]. */
  var sisa = 0L
    private set

  /** Ukuran seluruh file, diketahui setelah [buka]. */
  var ukuranFile = 0L
    private set

  /** False bila server tidak mendukung pengambilan per bagian: pakai cara biasa. */
  fun buka(): Boolean {
    AlamatIa.ingat(alamat)?.let { if (mulai < it.total) return bukaDikenal(it) }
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
      synchronized(gembok) {
        ukuranFile = total.groupValues[3].toLong()
        akhir = if (panjang < 0) ukuranFile else min(ukuranFile, mulai + panjang)
        sisa = akhir - mulai
        alamatAkhir = r.request.url.toString()
        AlamatIa.simpan(alamat, AlamatIa.Tujuan(alamatAkhir, ukuranFile))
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

  /** Alamat akhirnya sudah diketahui: semua sambungan langsung bekerja, tanpa menunggu jawaban pertama. */
  private fun bukaDikenal(t: AlamatIa.Tujuan): Boolean = synchronized(gembok) {
    akhir = if (panjang < 0) t.total else min(t.total, mulai + panjang)
    sisa = akhir - mulai
    ukuranFile = t.total
    alamatAkhir = t.url
    berikut = mulai
    aktif = jumlah
    repeat(jumlah) { utas { kerja(null, null, null) } }
    true
  }

  /** Seperti InputStream.read: menunggu sampai ada isi; -1 di akhir. */
  fun baca(tujuan: ByteArray, posisi: Int, banyak: Int): Int {
    if (banyak == 0) return 0
    synchronized(gembok) {
      while (true) {
        if (sisa == 0L) return -1
        val p = jendela.firstOrNull()
        if (p != null && terbaca == p.ukuran) { // sisanya diambil alih tepat di titik baca
          jendela.removeFirst()
          terbaca = 0
          gembok.notifyAll()
          continue
        }
        if (p != null && p.terisi > terbaca) {
          haus = false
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
        haus = true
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
      if (tutup || galat != null || aktif > batas) return null
      if (berikut < akhir && jendela.size < batas + batas / 2 + 1 && berikut - jendelaAwal() < batas * UKURAN_JATAH) break
      if (haus) bantu()?.let { return it }
      if (berikut >= akhir && jendela.all { it.terisi >= it.ukuran }) return null
      gembok.wait(200)
    }
    // Sekitar dua detik per potongan: cukup panjang supaya jeda antarpermintaan kecil, cukup pendek supaya
    // pemutar tidak lama menunggu satu sambungan. Bila cadangannya aman, potongannya dua kali lebih besar.
    val besar = when {
      nomor == 0 -> UKURAN_AWAL.toLong()
      laju == 0.0 -> UKURAN_KEDUA.toLong()
      else -> (laju * (if (haus) 2 else 4)).toLong().coerceIn(UKURAN_KECIL.toLong(), UKURAN_MAKS.toLong())
    }
    val ukuran = min(akhir - berikut, besar).toInt()
    nomor++
    maju = System.nanoTime()
    Potongan(berikut, ukuran).also {
      jendela.addLast(it)
      berikut += ukuran
    }
  }

  private fun jendelaAwal() = jendela.firstOrNull()?.awal ?: berikut

  /** Mengambil alih separuh sisa potongan terdepan yang belum selesai; seluruhnya bila macet. */
  private fun bantu(): Potongan? {
    val i = jendela.indexOfFirst { it.terisi < it.ukuran }
    val p = jendela.getOrNull(i) ?: return null
    val macet = System.nanoTime() - p.gerak > MACET
    val rumpang = p.ukuran - p.terisi
    if (!macet && rumpang < UKURAN_BELAH) return null
    val belah = if (macet) p.terisi else p.terisi + rumpang / 2
    val baru = Potongan(p.awal + belah, p.ukuran - belah)
    p.ukuran = belah
    jendela.add(i + 1, baru)
    gembok.notifyAll()
    return baru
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
        if (!tutup) AlamatIa.lupakan(alamat)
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
    while (p.terisi < p.ukuran) {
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
        if (p.terisi >= p.ukuran) return // sudah diambil alih
        // Penolakan server cepat dilaporkan; internet yang putus ditunggu.
        val tunggu = e !is Ditolak && System.nanoTime() - maju < sabar * 1_000_000
        if (++coba > ULANG && !tunggu) throw e
        synchronized(gembok) { if (!tutup) gembok.wait(min(TUNDA_MAKS, TUNDA shl min(coba, 4))) }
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
    val mulai = System.nanoTime()
    val semula = p.terisi
    while (p.terisi < p.ukuran) {
      val dibaca = masuk.read(sementara, 0, min(sementara.size, max(1, p.ukuran - p.terisi)))
      if (dibaca < 0) throw IOException("Sambungan terputus")
      synchronized(gembok) {
        if (tutup) throw IOException("Sudah ditutup")
        val n = min(dibaca, p.ukuran - p.terisi)
        if (n <= 0) return
        p.gerak = System.nanoTime()
        maju = p.gerak
        System.arraycopy(sementara, 0, p.isi, p.terisi, n)
        p.terisi += n
        if (p === jendela.firstOrNull()) gembok.notifyAll()
      }
    }
    val detik = (System.nanoTime() - mulai) / 1e9
    synchronized(gembok) {
      val kini = (p.terisi - semula) / max(0.01, detik)
      laju = if (laju == 0.0) kini else laju * 0.7 + kini * 0.3
    }
  }

  /** Server kewalahan: kurangi sambungan. Alamat hasil pengalihan basi: kembali ke alamat asal. */
  private fun tanggapi(kode: Int, url: String) = synchronized(gembok) {
    if (kode == 429 || kode == 503) batas = max(1, batas / 2)
    else if (url == alamatAkhir) {
      alamatAkhir = alamat
      AlamatIa.lupakan(alamat)
    }
  }

  companion object {
    const val UKURAN_AWAL = 64 * 1024
    private const val UKURAN_KECIL = 128 * 1024
    private const val UKURAN_KEDUA = 192 * 1024
    const val UKURAN_MAKS = 1024 * 1024
    private const val UKURAN_JATAH = 768L * 1024 // memori per sambungan
    private const val UKURAN_BELAH = 128 * 1024
    private const val MACET = 2_500_000_000L
    private const val ULANG = 4
    private const val TUNDA = 200L
    private const val TUNDA_MAKS = 1500L
    private val RENTANG = Regex("bytes (\\d+)-(\\d+)/(\\d+)")

    /**
     * HTTP/2 menggabungkan semua permintaan ke satu sambungan, padahal yang dibatasi IA justru per sambungan.
     * Sambungan disimpan sebentar supaya geser video dan video berikutnya tidak menyambung dari nol.
     */
    /** Jaringan HP berganti: sambungan lama sudah mati, jadi diputus sekarang, bukan ditunggu 10 detik. */
    fun jaringanBerganti(klien: OkHttpClient) {
      Thread {
        klien.dispatcher.cancelAll()
        klien.connectionPool.evictAll()
      }.start()
    }

    fun klienSejajar(): OkHttpClient = OkHttpClient.Builder()
      .protocols(listOf(okhttp3.Protocol.HTTP_1_1))
      .connectionPool(okhttp3.ConnectionPool(32, 2, TimeUnit.MINUTES))
      .connectTimeout(10, TimeUnit.SECONDS)
      .readTimeout(10, TimeUnit.SECONDS)
      .build()
  }
}
