package expo.modules.reelofffiles

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import kotlin.random.Random

class UjiIndeks {
  @get:Rule val folder = TemporaryFolder()
  private val isi = Random(5).nextBytes(2_000_001)
  private val server = Server(isi, jeda = 300)
  private val klien = UnduhSejajar.klienSejajar()
  private val gudang by lazy { GudangIndeks(File(folder.root, "indeks")) }

  @After fun akhir() = server.soket.close()

  private fun simpan(akhir: Int, alamat: String = server.alamat, total: Long = isi.size.toLong(), g: GudangIndeks = gudang) =
    g.Penulis(alamat, total, akhir.toLong()).use { p ->
      for (i in isi.indices step 10_000) p.tulis(isi.copyOfRange(i, minOf(isi.size, i + 10_000)), minOf(10_000, isi.size - i))
    }

  private fun baca(mulai: Long = 0, panjang: Long = -1) =
    BacaIndeks(klien, server.alamat, emptyMap(), mulai, panjang, 4, 0, gudang, gudang.ada(server.alamat)!!)

  private fun BacaIndeks.habiskan(): ByteArray {
    val hasil = java.io.ByteArrayOutputStream()
    val b = ByteArray(7000)
    while (true) {
      val n = baca(b, 0, b.size)
      if (n < 0) return hasil.toByteArray()
      hasil.write(b, 0, n)
    }
  }

  @Test fun indeks_dari_hp_sisanya_dari_server() {
    simpan(700_123)
    baca().use { u ->
      assertEquals(isi.size.toLong(), u.sisa)
      val t = System.nanoTime()
      val b = ByteArray(700_123)
      var ada = 0
      while (ada < b.size) ada += u.baca(b, ada, b.size - ada)
      assertTrue("indeks tidak boleh menunggu server", (System.nanoTime() - t) / 1e6 < 250)
      assertArrayEquals(isi.copyOf(b.size), b)
      assertArrayEquals(isi.copyOfRange(b.size, isi.size), u.habiskan())
    }
    assertTrue(server.rentang.all { it.first >= 700_123 })
  }

  @Test fun mulai_di_tengah_dan_potongan_pendek() {
    simpan(700_123)
    baca(500_000).use { assertArrayEquals(isi.copyOfRange(500_000, isi.size), it.habiskan()) }
    server.rentang.clear()
    baca(100, 5000).use { assertArrayEquals(isi.copyOfRange(100, 5100), it.habiskan()) }
    assertTrue(server.rentang.isEmpty())
  }

  @Test fun file_server_berganti_membuang_indeks() {
    simpan(700_123, total = isi.size + 5L)
    baca().use { u ->
      try {
        u.habiskan()
        fail()
      } catch (_: IOException) {
        assertNull(gudang.ada(server.alamat))
      }
    }
  }

  @Test fun hanya_yang_lengkap_disimpan() {
    gudang.Penulis("a", 100, 50).use { it.tulis(isi, 49) }
    assertNull(gudang.ada("a"))
    gudang.Penulis("a", 100, 50).use { it.tulis(isi, 80) }
    assertEquals(50, gudang.ada("a")!!.akhir)
    assertEquals(1, File(folder.root, "indeks").list()!!.size)
  }

  @Test fun yang_lama_dibuang_saat_penuh() {
    val g = GudangIndeks(File(folder.root, "kecil"), 250_000)
    for ((i, a) in listOf("a", "b", "c").withIndex()) {
      simpan(100_000, a, g = g)
      File(folder.root, "kecil").listFiles()!!.filter { it.lastModified() > 1e12 }.forEach { it.setLastModified(1000L + i * 10_000) }
    }
    simpan(100_000, "d", g = g)
    assertNull(g.ada("a"))
    assertNull(g.ada("b"))
    assertNotNull(g.ada("d"))
  }
}
