package uji

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Debug
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.PixelCopy
import android.view.ViewGroup.LayoutParams
import android.widget.FrameLayout
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import expo.modules.reelofffiles.KanvasGambar
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import uji.gambar.Layar
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.min

/** Menampilkan gambar uji di layar sungguhan lalu mencocokkan pikselnya dengan file. */
@RunWith(AndroidJUnit4::class)
class UjiKanvas {
  private val alat = InstrumentationRegistry.getInstrumentation()
  private lateinit var adegan: ActivityScenario<Layar>
  private lateinit var bingkai: FrameLayout
  private lateinit var kanvas: KanvasGambar
  private var layar: Activity? = null
  @Volatile private var ukuran: Pair<Int, Int>? = null
  @Volatile private var gagal: Boolean? = null
  @Volatile private var sibuk = false

  @Before fun buka() {
    adegan = ActivityScenario.launch(Layar::class.java)
    adegan.onActivity { a ->
      layar = a
      bingkai = FrameLayout(a)
      kanvas = KanvasGambar(a).apply {
        saatSiap = { w, h -> ukuran = w to h }
        saatGagal = { gagal = it }
        saatSibuk = { sibuk = it }
      }
      bingkai.addView(kanvas, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
      a.setContentView(FrameLayout(a).apply {
        setBackgroundColor(Color.BLACK)
        addView(bingkai, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
      })
    }
    alat.waitForIdleSync()
  }

  @After fun tutup() = adegan.close()

  private fun berkas(nama: String) = File(alat.targetContext.cacheDir, nama).also { f ->
    if (!f.exists()) alat.context.assets.open(nama).use { i -> f.outputStream().use { i.copyTo(it) } }
  }

  private fun tunggu(apa: String, batas: Long = 90_000, sudah: () -> Boolean) {
    val akhir = SystemClock.elapsedRealtime() + batas
    while (!sudah()) {
      if (SystemClock.elapsedRealtime() > akhir) throw AssertionError("Terlalu lama: $apa")
      SystemClock.sleep(20)
    }
  }

  private fun muat(nama: String): Long {
    val uri = Uri.fromFile(berkas(nama))
    ukuran = null
    gagal = null
    val awal = SystemClock.elapsedRealtime()
    alat.runOnMainSync { kanvas.muat { uri } }
    tunggu("membuka $nama") { ukuran != null || gagal != null }
    return SystemClock.elapsedRealtime() - awal
  }

  private val pas get() = ukuran!!.let { (w, h) -> min(kanvas.width.toDouble() / w, kanvas.height.toDouble() / h) }

  /** Zoom [kali] dari ukuran pas, dengan piksel gambar (gx, gy) di tengah layar. */
  private fun zoom(kali: Double, gx: Int, gy: Int) {
    val (w, h) = ukuran!!
    val s = kali.toFloat()
    alat.runOnMainSync {
      bingkai.scaleX = s
      bingkai.scaleY = s
      bingkai.translationX = Math.round((w / 2 - gx) * pas * kali).toFloat()
      bingkai.translationY = Math.round((h / 2 - gy) * pas * kali).toFloat()
    }
  }

  private fun tenang() {
    SystemClock.sleep(200)
    tunggu("petak tajam") { !sibuk }
    SystemClock.sleep(150)
  }

  private fun potret(): Bitmap {
    val akar = layar!!.window.decorView
    val b = Bitmap.createBitmap(akar.width, akar.height, Bitmap.Config.ARGB_8888)
    val selesai = CountDownLatch(1)
    var hasil = -1
    PixelCopy.request(layar!!.window, b, { hasil = it; selesai.countDown() }, Handler(Looper.getMainLooper()))
    selesai.await(10, TimeUnit.SECONDS)
    assertEquals(PixelCopy.SUCCESS, hasil)
    return b
  }

  private fun catat(teks: String) = Log.i("UKUR", teks)

  private fun memori(): String {
    val m = Debug.MemoryInfo().also(Debug::getMemoryInfo)
    return "PSS ${m.totalPss / 1024} MB"
  }

  /** Setiap piksel layar harus sama persis dengan satu piksel file. */
  private fun cocokkan(gx: Int, gy: Int) {
    val (w, h) = ukuran!!
    val b = potret()
    val letak = IntArray(2).also { l -> alat.runOnMainSync { (bingkai.parent as FrameLayout).getLocationInWindow(l) } }
    val x0 = letak[0] + kanvas.width / 2 + Math.round((w / 2 - gx).toDouble()).toInt() - w / 2
    val y0 = letak[1] + kanvas.height / 2 + Math.round((h / 2 - gy).toDouble()).toInt() - h / 2
    var salah = 0
    var diperiksa = 0
    var contoh = ""
    for (sy in letak[1] + 60 until letak[1] + kanvas.height - 60 step 3) {
      for (sx in letak[0] + 4 until letak[0] + kanvas.width - 4 step 3) {
        val x = sx - x0
        val y = sy - y0
        if (x !in 0 until w || y !in 0 until h) continue
        diperiksa++
        val harus = Color.rgb(x and 255, y and 255, ((x shr 8) * 7 + (y shr 8) * 13) and 255)
        val ada = b.getPixel(sx, sy)
        if (ada != harus) {
          salah++
          if (contoh.isEmpty()) contoh = "di ($x,$y) ada ${Integer.toHexString(ada)}, harus ${Integer.toHexString(harus)}"
        }
      }
    }
    assertTrue("terlalu sedikit yang diperiksa", diperiksa > 20_000)
    assertEquals("dari $diperiksa piksel; $contoh", 0, salah)
    catat("cocok $diperiksa piksel di sekitar ($gx,$gy)")
  }

  private fun satuBandingSatu(nama: String, w: Int, h: Int) {
    val buka = muat(nama)
    assertEquals(w to h, ukuran)
    catat("$nama dibuka $buka ms, ${memori()}")
    for ((gx, gy) in listOf(w / 2 to h / 2, w - 700 to h - 900, 800 to 1200)) {
      zoom(1 / pas, gx, gy)
      tenang()
      catat("$nama 1:1 dibaca ${kanvas.lamaBaca} ms, ${memori()}")
      cocokkan(gx, gy)
    }
  }

  @Test fun png_16k_tampil_piksel_demi_piksel() = satuBandingSatu("pola16k.png", 16384, 16384)

  @Test fun png_8k_tampil_piksel_demi_piksel() = satuBandingSatu("pola8k.png", 4320, 7680)

  @Test fun cubit_dan_geser_cepat_berakhir_tajam() {
    muat("pola16k.png")
    val akhir = 1 / pas
    var puncak = 0L
    for (i in 0..120) {
      zoom(1 + (akhir - 1) * i / 120, 8192 - i * 20, 8192 + i * 25)
      SystemClock.sleep(16)
      puncak = maxOf(puncak, Debug.getPss())
    }
    repeat(40) { zoom(akhir, 5000 + it * 60, 11000 - it * 40); SystemClock.sleep(16) }
    tenang()
    cocokkan(5000 + 39 * 60, 11000 - 39 * 40)
    catat("cubit 16K: puncak PSS ${puncak / 1024} MB")
    // Kembali ke ukuran pas: petak dilepas, dan bisa ditutup saat masih membaca.
    zoom(1.0, 8192, 8192)
    tenang()
    zoom(akhir, 8192, 16000)
    SystemClock.sleep(100)
    alat.runOnMainSync { kanvas.lepas() }
    SystemClock.sleep(500)
    catat("setelah dilepas ${memori()}")
  }

  @Test fun foto_besar_terbuka_dan_terukur() {
    for (nama in listOf("foto8k.jpg", "foto8k-progresif.jpg", "foto8k.png", "foto8k.webp", "foto16k.jpg")) {
      val buka = muat(nama)
      assertNotNull("$nama gagal dibuka", ukuran)
      val (w, h) = ukuran!!
      zoom(1 / pas, w / 2, h - 600)
      tenang()
      catat("$nama buka $buka ms, 1:1 bagian bawah ${kanvas.lamaBaca} ms, ${memori()}")
      assertTrue(kanvas.lamaBaca > 0)
    }
  }

  /** Tergantung RAM: tampil, atau menolak dengan alasan. Tidak boleh menutup aplikasi. */
  @Test fun progresif_16k_tidak_merobohkan_aplikasi() {
    muat("foto16k-progresif.jpg")
    val m = ActivityManager.MemoryInfo()
    (alat.targetContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(m)
    catat("foto16k-progresif: ${if (ukuran != null) "tampil" else "ditolak"}, RAM bebas ${m.availMem shr 20} MB, ${memori()}")
    if (ukuran == null) assertEquals(true, gagal)
  }

  @Test fun semua_arah_exif_benar() {
    val warna = listOf(Color.RED, Color.GREEN, Color.BLUE, Color.YELLOW)
    for (arah in 1..8) {
      muat("arah$arah.jpg")
      assertEquals("arah $arah", 3000 to 2000, ukuran)
      for (tajam in listOf(false, true)) {
        warna.forEachIndexed { i, c ->
          val gx = 750 + i % 2 * 1500
          val gy = 500 + i / 2 * 1000
          zoom(if (tajam) 1.5 / pas else 1.0, if (tajam) gx else 1500, if (tajam) gy else 1000)
          tenang()
          val b = potret()
          val l = IntArray(2).also { l -> alat.runOnMainSync { (bingkai.parent as FrameLayout).getLocationInWindow(l) } }
          val x = l[0] + kanvas.width / 2 + if (tajam) 0 else ((gx - 1500) * pas).toInt()
          val y = l[1] + kanvas.height / 2 + if (tajam) 0 else ((gy - 1000) * pas).toInt()
          val p = b.getPixel(x, y)
          val beda = maxOf(abs(Color.red(p) - Color.red(c)), abs(Color.green(p) - Color.green(c)), abs(Color.blue(p) - Color.blue(c)))
          assertTrue("arah $arah sudut $i tajam $tajam: ${Integer.toHexString(p)}", beda < 12)
        }
      }
    }
  }

  @Test fun transparan_tidak_menumpuk() {
    muat("transparan.png")
    zoom(1 / pas, 2048, 2048)
    tenang()
    val p = potret().let { it.getPixel(it.width / 2, it.height / 2) }
    assertTrue(Integer.toHexString(p), abs(Color.red(p) - 128) <= 2)
  }

  @Test fun file_rusak_dilaporkan() {
    val f = File(alat.targetContext.cacheDir, "rusak.jpg").apply { writeBytes(ByteArray(5000) { 7 }) }
    alat.runOnMainSync { kanvas.muat { Uri.fromFile(f) } }
    tunggu("laporan gagal") { gagal != null }
    assertEquals(false, gagal)
  }
}
