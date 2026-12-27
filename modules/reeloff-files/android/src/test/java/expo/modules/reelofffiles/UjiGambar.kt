package expo.modules.reelofffiles

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import kotlin.random.Random

class UjiGambar {
  private val mb = 1L shl 20

  @Test fun cuplikan_selalu_minimal_satu_piksel_per_piksel_layar() {
    assertEquals(1, HitungGambar.cuplikan(0.3))
    assertEquals(1, HitungGambar.cuplikan(1.0))
    assertEquals(1, HitungGambar.cuplikan(1.99))
    assertEquals(2, HitungGambar.cuplikan(2.0))
    assertEquals(8, HitungGambar.cuplikan(13.4))
  }

  @Test fun bagian_memuat_yang_terlihat_dan_tetap_di_jatah() {
    val acak = Random(1)
    repeat(20_000) {
      val w = acak.nextInt(1, 20_000)
      val h = acak.nextInt(1, 20_000)
      val x = acak.nextInt(0, w)
      val y = acak.nextInt(0, h)
      val lihat = Kotak(x, y, acak.nextInt(x + 1, w + 1), acak.nextInt(y + 1, h + 1))
      val s = 1 shl acak.nextInt(0, 5)
      val r = HitungGambar.bagian(lihat, w, h, s, acak.nextDouble(0.0, 1.0), 32 * mb, 4096)
      assertTrue("$r $lihat", r.kotak.memuat(lihat))
      assertTrue(r.kotak.kiri >= 0 && r.kotak.atas >= 0 && r.kotak.kanan <= w && r.kotak.bawah <= h)
      assertTrue(HitungGambar.byte(r.kotak, r.cuplikan) <= 32 * mb)
      assertEquals(0, r.kotak.kiri % r.cuplikan)
      assertEquals(0, r.kotak.atas % r.cuplikan)
      assertTrue(r.cuplikan >= s)
    }
    // Satu layar HP pada 1:1 dari gambar 16K muat dengan pinggirannya, tanpa dikecilkan.
    val layar = Kotak(8000, 8000, 8000 + 1220, 8000 + 2712)
    val r = HitungGambar.bagian(layar, 16384, 16384, 1, 0.25, 96 * mb, 8192)
    assertEquals(1, r.cuplikan)
    assertTrue(r.kotak.lebar > 1700)
  }

  private fun jpeg(tanda: Int, faktor: List<Int>) = ByteArrayOutputStream().also { o ->
    DataOutputStream(o).run {
      writeShort(0xFFD8)
      writeShort(0xFFE1); writeShort(2 + 70_00); write(ByteArray(70_00))
      writeByte(0xFF); writeByte(tanda); writeShort(8 + 3 * faktor.size)
      write(ByteArray(5)); writeByte(faktor.size)
      faktor.forEach { writeByte(1); writeByte(it); writeByte(0) }
    }
  }.toByteArray().inputStream()

  @Test fun memori_kerja_menurut_jenis_file() {
    assertEquals(0L, HitungGambar.memoriKerja(jpeg(0xC0, listOf(0x22, 0x11, 0x11)), 100, 100))
    assertEquals(30_000L, HitungGambar.memoriKerja(jpeg(0xC2, listOf(0x22, 0x11, 0x11)), 100, 100))
    assertEquals(60_000L, HitungGambar.memoriKerja(jpeg(0xC2, listOf(0x11, 0x11, 0x11)), 100, 100))
    val png = ByteArray(33).also { it[0] = 0x89.toByte(); it[1] = 0x50 }
    assertEquals(0L, HitungGambar.memoriKerja(png.inputStream(), 100, 100))
    png[28] = 1
    assertEquals(40_000L, HitungGambar.memoriKerja(png.inputStream(), 100, 100))
    fun webp(jenis: String) = ("RIFF0000WEBP$jenis").toByteArray().inputStream()
    assertEquals(0L, HitungGambar.memoriKerja(webp("VP8 "), 100, 100))
    assertEquals(40_000L, HitungGambar.memoriKerja(webp("VP8L"), 100, 100))
    assertEquals(0L, HitungGambar.memoriKerja(byteArrayOf(-1).inputStream(), 100, 100))
  }

  // ---------- simpanan ----------

  @get:Rule val sementara = TemporaryFolder()
  private val isi = Random(7).nextBytes(3_000_000)
  private val klien = UnduhSejajar.klienSejajar()

  @Test fun diunduh_sekali_lalu_dibaca_dari_hp() {
    for (sejajar in listOf(1, 8)) {
      val s = Server(isi)
      val simpanan = SimpananGambar(sementara.newFolder(), klien)
      var terakhir = 0L to 0L
      val f = simpanan.ambil(s.alamat, sejajar) { a, t -> terakhir = a to t }
      assertArrayEquals(isi, f.readBytes())
      assertEquals(isi.size.toLong() to isi.size.toLong(), terakhir)
      s.soket.close()
      assertEquals(f, simpanan.ambil(s.alamat, sejajar))
      simpanan.kosongkan()
      assertFalse(f.exists())
    }
  }

  @Test fun unduhan_terputus_dilanjutkan() {
    val s = Server(isi)
    val folder = sementara.newFolder()
    val simpanan = SimpananGambar(folder, klien)
    s.matiSetelah = 1_500_000
    try {
      simpanan.ambil(s.alamat, 4)
      fail()
    } catch (_: IOException) {
    }
    val separuh = folder.listFiles()!!.single().length()
    assertTrue("$separuh", separuh in 500_000L until isi.size)
    s.matiSetelah = Long.MAX_VALUE
    s.rentang.clear()
    assertArrayEquals(isi, simpanan.ambil(s.alamat, 4).readBytes())
    assertTrue(s.rentang.minOf { it.first } >= separuh)
  }

  @Test(timeout = 10_000) fun dibatalkan_dari_utas_lain() {
    val s = Server(isi, laju = 200_000)
    val u = SimpananGambar.Unduhan()
    Thread { Thread.sleep(300); u.close() }.start()
    try {
      SimpananGambar(sementara.newFolder(), klien).ambil(s.alamat, 4, u)
      fail()
    } catch (_: IOException) {
    }
  }

  @Test fun yang_lama_dibuang_bila_melewati_batas() {
    val folder = sementara.newFolder()
    val lama = File(folder, "lama").apply { writeBytes(ByteArray(2_000_000)); setLastModified(1000) }
    val baru = File(folder, "baru").apply { writeBytes(ByteArray(1_000_000)); setLastModified(2000) }
    val f = SimpananGambar(folder, klien, batas = 4_500_000).ambil(Server(isi).alamat, 4)
    assertFalse(lama.exists())
    assertTrue(baru.exists() && f.exists())
  }
}
