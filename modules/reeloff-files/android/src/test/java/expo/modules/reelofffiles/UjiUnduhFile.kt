package expo.modules.reelofffiles

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread
import kotlin.random.Random

class UjiUnduhFile {
  @get:Rule val folder = TemporaryFolder()
  private val isi = Random(3).nextBytes(9_000_001)
  private val klien = UnduhSejajar.klienSejajar()
  private lateinit var server: Server
  private lateinit var file: File

  @Before fun awal() {
    server = Server(isi)
    file = File(folder.root, "a/hasil.mp4")
  }

  @After fun akhir() = server.soket.close()

  private fun unduh(s: Server = server, jumlah: Int = 8, sediaan: List<UnduhFile.Sediaan> = emptyList(), lega: () -> Boolean = { true }) =
    UnduhFile(klien, s.alamat, file, jumlah, sediaan, lega)

  private fun periksa() {
    assertArrayEquals(isi, file.readBytes())
    assertEquals(listOf("hasil.mp4"), file.parentFile!!.list()!!.toList())
  }

  @Test fun utuh_lewat_pengalihan_dan_gangguan() {
    server.alih = true
    server.putus.set(4)
    server.sibuk.set(3)
    var akhir = 0L to 0L
    assertTrue(unduh().jalankan { a, b -> akhir = a to b })
    assertEquals(isi.size.toLong() to isi.size.toLong(), akhir)
    periksa()
  }

  @Test fun semua_sambungan_sibuk_sampai_akhir() {
    val lambat = Server(isi, 600_000) // satu sambungan 15 detik
    val t = System.nanoTime()
    assertTrue(unduh(lambat).jalankan { _, _ -> })
    val detik = (System.nanoTime() - t) / 1e9
    assertTrue("$detik", detik < 3.2)
    periksa()
  }

  @Test fun dihentikan_lalu_lanjut_tanpa_mengulang() {
    val lambat = Server(isi, 600_000)
    val u = unduh(lambat)
    var ada = 0L
    thread { Thread.sleep(900); u.close() }
    assertFalse(u.jalankan { a, _ -> ada = a })
    assertTrue("$ada", ada in 1_000_000..8_000_000)
    var pertama = -1L
    assertTrue(unduh().jalankan { a, _ -> if (pertama < 0) pertama = a })
    assertTrue("$pertama < $ada", pertama >= ada - 600_000)
    periksa()
  }

  @Test fun peta_rusak_mulai_dari_awal() {
    file.parentFile!!.mkdirs()
    file.writeBytes(ByteArray(isi.size))
    File(file.path + UnduhFile.AKHIRAN_PETA).writeText("${isi.size}\n5 x")
    assertTrue(unduh().jalankan { _, _ -> })
    periksa()
  }

  @Test fun isi_dari_cache_tidak_diunduh_lagi() {
    fun potong(a: Int, b: Int) = UnduhFile.Sediaan(
      a.toLong(), (b - a).toLong(), File(folder.root, "c$a").apply { writeBytes(isi.copyOfRange(a, b)) },
    )
    val ada = listOf(potong(0, 3_000_000), potong(3_000_000, 4_000_000), potong(6_000_000, 8_000_000))
    server.rentang.clear()
    assertTrue(unduh(sediaan = ada).jalankan { _, _ -> })
    periksa()
    val milik = listOf(4_000_000L until 6_000_000L, 8_000_000L until isi.size.toLong())
    assertTrue(server.rentang.filter { it.second > 0 }.all { r -> milik.any { r.first in it && r.second in it } })
  }

  @Test fun seluruhnya_sudah_ada() {
    val f = File(folder.root, "c").apply { writeBytes(isi) }
    assertTrue(unduh(sediaan = listOf(UnduhFile.Sediaan(0, isi.size.toLong(), f))).jalankan { _, _ -> })
    periksa()
  }

  @Test fun mengalah_saat_video_butuh_jaringan() {
    val lambat = Server(isi, 600_000)
    val u = unduh(lambat, lega = { false })
    var ada = 0L
    thread { Thread.sleep(2000); u.close() }
    assertFalse(u.jalankan { a, _ -> ada = a })
    assertTrue("$ada", ada in 800_000..4_000_000)
  }

  @Test fun tanpa_rentang_dan_file_kecil() {
    server.tanpaRentang = true
    assertTrue(unduh().jalankan { _, _ -> })
    periksa()
    val mini = Server(isi.copyOf(10))
    file.delete()
    assertTrue(unduh(mini).jalankan { _, _ -> })
    assertArrayEquals(isi.copyOf(10), file.readBytes())
  }

  @Test fun gagal_tetap_dilaporkan() {
    server.matiSetelah = 0
    try {
      unduh().jalankan { _, _ -> }
      fail()
    } catch (e: IOException) {
      assertTrue(e.message!!, "404" in e.message!!)
    }
  }

  @Test fun letak_indeks_video() {
    fun kotak(jenis: String, n: Int) = byteArrayOf((n shr 24).toByte(), (n shr 16).toByte(), (n shr 8).toByte(), n.toByte()) + jenis.toByteArray()
    val depan = kotak("ftyp", 32) + ByteArray(24) + kotak("moov", 6_207_076) + ByteArray(100)
    assertEquals(6_207_108L, IndeksVideo.akhir(depan, depan.size))
    val belakang = kotak("ftyp", 32) + ByteArray(24) + kotak("mdat", 1000) + ByteArray(100)
    assertEquals(0L, IndeksVideo.akhir(belakang, belakang.size))
    assertEquals(0L, IndeksVideo.akhir(ByteArray(4096), 4096))
    assertEquals(0L, IndeksVideo.akhir(isi, 4096))
  }
}
