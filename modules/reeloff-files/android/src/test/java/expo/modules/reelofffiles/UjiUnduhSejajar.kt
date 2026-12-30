package expo.modules.reelofffiles

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.IOException
import java.net.ServerSocket
import java.net.Socket
import java.util.Collections
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.random.Random

/** Server kecil yang meniru IA: tiap sambungan dibatasi kecepatannya, dan bisa dibuat rewel. */
internal class Server(val isi: ByteArray, val laju: Int = 0, val jeda: Long = 0) {
  val macet = AtomicInteger() // sekian balasan berikutnya diam di tengah tanpa putus
  val soket = ServerSocket(0)
  val alamat = "http://127.0.0.1:${soket.localPort}/video.mp4"
  val rentang: MutableList<Pair<Long, Long>> = Collections.synchronizedList(mutableListOf())
  val kini = AtomicInteger()
  val puncak = AtomicInteger()
  val dialihkan = AtomicInteger()
  @Volatile var tanpaRentang = false
  @Volatile var alih = false
  val putus = AtomicInteger() // sekian balasan berikutnya diputus di tengah
  @Volatile var luring = false // internet putus: sambungan lama dan baru langsung mati
  val sibuk = AtomicInteger() // sekian balasan berikutnya 503
  @Volatile var matiSetelah = Long.MAX_VALUE // permintaan mulai dari posisi ini selalu 404

  init {
    thread(isDaemon = true) { runCatching { while (true) soket.accept().let { s -> thread(isDaemon = true) { runCatching { layani(s) } } } } }
  }

  private fun layani(s: Socket) = s.use {
    val masuk = s.getInputStream().bufferedReader()
    val keluar = s.getOutputStream()
    while (!luring) {
      val jalur = masuk.readLine()?.split(' ')?.getOrNull(1) ?: return@use
      var dari = 0L
      var sampai = isi.size - 1L
      while (true) {
        val b = masuk.readLine() ?: return@use
        if (b.isEmpty()) break
        Regex("(?i)range: bytes=(\\d+)-(\\d+)").find(b)?.let { dari = it.groupValues[1].toLong(); sampai = minOf(sampai, it.groupValues[2].toLong()) }
      }
      if (luring) return@use
      if (jeda > 0) Thread.sleep(jeda)
      if (alih && jalur == "/video.mp4") {
        dialihkan.incrementAndGet()
        keluar.write("HTTP/1.1 302 Found\r\nLocation: /asli.mp4\r\nContent-Length: 0\r\n\r\n".toByteArray())
        continue
      }
      rentang += dari to sampai
      if (dari >= matiSetelah) { keluar.write("HTTP/1.1 404 x\r\nContent-Length: 0\r\n\r\n".toByteArray()); continue }
      if (dari > 0 && sibuk.getAndUpdate { maxOf(0, it - 1) } > 0) { keluar.write("HTTP/1.1 503 x\r\nContent-Length: 0\r\n\r\n".toByteArray()); continue }
      puncak.accumulateAndGet(kini.incrementAndGet(), ::maxOf)
      try {
        val n = (sampai - dari + 1).toInt()
        keluar.write(
          if (tanpaRentang) "HTTP/1.1 200 OK\r\nContent-Length: ${isi.size}\r\n\r\n".toByteArray()
          else "HTTP/1.1 206 x\r\nContent-Range: bytes $dari-$sampai/${isi.size}\r\nContent-Length: $n\r\n\r\n".toByteArray(),
        )
        val potong = dari > 0 && putus.getAndUpdate { maxOf(0, it - 1) } > 0
        var i = dari.toInt()
        val ujung = if (potong) i + n / 2 else i + n
        val diam = dari > 0 && macet.getAndUpdate { maxOf(0, it - 1) } > 0
        while (i < ujung) {
          if (diam && i > dari + n / 2) Thread.sleep(8000)
          if (luring) return@use
          val k = minOf(8192, ujung - i)
          keluar.write(isi, i, k)
          i += k
          if (laju > 0) Thread.sleep(k * 1000L / laju)
        }
        if (potong) return@use
      } finally {
        kini.decrementAndGet()
      }
    }
  }
}

class UjiUnduhSejajar {
  private val isi = Random(7).nextBytes(3_000_001)
  private var server = Server(isi)
  private val klien = UnduhSejajar.klienSejajar()

  @Before fun awal() { server = Server(isi) }

  @After fun akhir() { server.soket.close() }

  private fun unduh(mulai: Long = 0, panjang: Long = -1, jumlah: Int = 8, s: Server = server) =
    UnduhSejajar(klien, s.alamat, mapOf("User-Agent" to "uji"), mulai, panjang, jumlah)

  private fun UnduhSejajar.habiskan(): ByteArray {
    val hasil = java.io.ByteArrayOutputStream()
    val b = ByteArray(10_007)
    while (true) {
      val n = baca(b, 3, b.size - 3)
      if (n < 0) return hasil.toByteArray()
      hasil.write(b, 3, n)
    }
  }

  @Test fun isi_utuh_dari_awal_tengah_dan_sebagian() {
    for ((mulai, panjang) in listOf(0L to -1L, 1_234_567L to -1L, 500L to 700_000L, 2_999_990L to -1L, 2_900_000L to 9_000_000L)) {
      unduh(mulai, panjang).use { u ->
        assertTrue(u.buka())
        val harap = isi.copyOfRange(mulai.toInt(), if (panjang < 0) isi.size else minOf(isi.size.toLong(), mulai + panjang).toInt())
        assertEquals(harap.size.toLong(), u.sisa)
        assertArrayEquals(harap, u.habiskan())
        assertEquals(-1, u.baca(ByteArray(1), 0, 1))
      }
    }
  }

  @Test fun lebih_cepat_dari_satu_sambungan() {
    val lambat = Server(isi, 400_000)
    unduh(s = lambat).use { u ->
      val t = System.nanoTime()
      assertTrue(u.buka())
      u.habiskan()
      val detik = (System.nanoTime() - t) / 1e9
      assertTrue("$detik detik; satu sambungan 7,5 detik", detik < 2.5)
      assertTrue("${lambat.puncak}", lambat.puncak.get() in 6..8)
    }
    assertTrue(lambat.rentang.zipWithNext().all { (a, b) -> a != b })
  }

  @Test fun gangguan_dilanjutkan_tanpa_merusak_isi() {
    server.putus.set(3)
    server.sibuk.set(2)
    server.alih = true
    unduh().use { u ->
      assertTrue(u.buka())
      assertArrayEquals(isi, u.habiskan())
    }
  }

  @Test fun sambungan_macet_tidak_menahan_pemutar() {
    val pelan = Server(isi, 2_000_000)
    pelan.macet.set(2)
    unduh(s = pelan).use { u ->
      val t = System.nanoTime()
      assertTrue(u.buka())
      assertArrayEquals(isi, u.habiskan())
      val detik = (System.nanoTime() - t) / 1e9
      assertTrue("$detik detik; menunggu yang macet = 8 detik", detik < 6)
    }
  }

  @Test fun internet_putus_ditunggu_lalu_lanjut() {
    val pelan = Server(isi, 400_000)
    UnduhSejajar(klien, pelan.alamat, emptyMap(), 0, -1, 4, 30_000).use { u ->
      assertTrue(u.buka())
      thread { Thread.sleep(500); pelan.luring = true; Thread.sleep(6000); pelan.luring = false }
      val t = System.nanoTime()
      assertArrayEquals(isi, u.habiskan())
      assertTrue((System.nanoTime() - t) / 1e9 > 6)
    }
  }

  @Test fun internet_putus_terlalu_lama_dilaporkan() {
    val pelan = Server(isi, 400_000)
    UnduhSejajar(klien, pelan.alamat, emptyMap(), 0, -1, 4, 5_000).use { u ->
      assertTrue(u.buka())
      thread { Thread.sleep(300); pelan.luring = true }
      val t = System.nanoTime()
      try {
        u.habiskan()
        fail()
      } catch (_: IOException) {
        assertTrue((System.nanoTime() - t) / 1e9 in 4.0..15.0)
      }
    }
  }

  @Test fun pembukaan_kedua_tidak_lewat_pengalihan() {
    server.alih = true
    unduh().use { it.buka(); it.habiskan() }
    val lama = server.dialihkan.get()
    unduh(1_000_000).use { u ->
      assertTrue(u.buka())
      assertArrayEquals(isi.copyOfRange(1_000_000, isi.size), u.habiskan())
    }
    assertEquals(lama, server.dialihkan.get())
  }

  @Test fun berhenti_mengunduh_saat_pemutar_tidak_membaca() {
    val besar = Server(Random(1).nextBytes(30_000_000))
    unduh(s = besar).use { u ->
      assertTrue(u.buka())
      Thread.sleep(1500)
      // Titik terjauh, bukan jumlah permintaan: bagian yang diambil alih sambungan lain diminta dua kali.
      // Batasnya 768 KB per sambungan, ditambah satu potongan terbesar yang boleh melewatinya.
      val terjauh = synchronized(besar.rentang) { besar.rentang.maxOf { it.second } } + 1
      assertTrue("$terjauh", terjauh < 8 * 768 * 1024 + UnduhSejajar.UKURAN_MAKS)
    }
  }

  @Test fun server_tanpa_rentang_dan_file_hilang_diserahkan_ke_cara_biasa() {
    server.tanpaRentang = true
    unduh().use { assertFalse(it.buka()) }
    server.tanpaRentang = false
    server.matiSetelah = 0
    unduh().use { assertFalse(it.buka()) }
  }

  @Test fun gagal_terus_dilaporkan_setelah_isi_sebelumnya_diberikan() {
    server.matiSetelah = 1_000_000
    unduh().use { u ->
      assertTrue(u.buka())
      var n = 0
      try {
        val b = ByteArray(9000)
        while (true) n += u.baca(b, 0, b.size)
      } catch (e: IOException) {
        assertTrue(e.message!!, "404" in e.message!!)
      }
      assertTrue("$n", n > 500_000)
    }
  }

  @Test(timeout = 5000) fun ditutup_membebaskan_pembaca() {
    val macet = Server(isi, 2000)
    val u = unduh(s = macet)
    assertTrue(u.buka())
    thread { Thread.sleep(300); u.close() }
    try {
      u.habiskan()
      fail()
    } catch (_: IOException) {
    }
    Thread.sleep(300)
    assertTrue(Thread.getAllStackTraces().keys.count { it.name == "reeloff-sejajar" } == 0)
  }

  /** REELOFF_UJI_IA=<alamat> mengukur server IA sungguhan. */
  @Test fun ukur_ia_sungguhan() {
    val alamat = System.getenv("REELOFF_UJI_IA") ?: return
    for (jumlah in listOf(1, 4, 8, 12)) {
      UnduhSejajar(klien, alamat, emptyMap(), 100_000_000L * jumlah / 2, 8_000_000, jumlah).use { u ->
        val t = System.nanoTime()
        check(u.buka())
        val b = ByteArray(65536)
        var n = 0
        var mulai = 0.0
        while (n < 8_000_000 && (System.nanoTime() - t) / 1e9 < 20) {
          val k = u.baca(b, 0, b.size)
          if (k < 0) break
          n += k
          if (mulai == 0.0 && n > 330_000) mulai = (System.nanoTime() - t) / 1e9
        }
        val d = (System.nanoTime() - t) / 1e9
        println("UKUR $jumlah sambungan: ${(n / d / 1000).toInt()} KB/s, 330 KB pertama dalam ${"%.1f".format(mulai)} detik")
      }
    }
  }
}
