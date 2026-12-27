package expo.modules.reelofffiles

import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.SystemClock
import android.view.View
import android.view.ViewTreeObserver
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Menampilkan gambar sebesar apa pun pada resolusi aslinya. Zoom dan geser dilakukan induknya
 * (transform React Native); kanvas ini hanya melihat seberapa besar ia tampil di layar, lalu
 * membaca bagian yang terlihat pada ketajaman yang pas.
 *
 * Ada dua lapis: [dasar] seluruh gambar setajam layar saat tidak dizoom, dan [bagian] satu petak
 * yang lebih tajam di tempat yang sedang dilihat. Satu petak besar, bukan banyak petak kecil,
 * karena JPEG dan PNG harus dibaca dari atas: dua puluh petak berarti dua puluh kali membaca.
 */
class KanvasGambar(context: Context, private val grafis: Boolean = true) : View(context), ComponentCallbacks2 {
  private class Petak(val kotak: Kotak, val cuplikan: Int, val gambar: Bitmap) {
    val tujuan = RectF(kotak.kiri.toFloat(), kotak.atas.toFloat(), kotak.kanan.toFloat(), kotak.bawah.toFloat())
  }

  /** Mengembalikan alamat file di HP (mengunduhnya dulu bila perlu). Dipanggil di utas lain. */
  fun interface Penyedia {
    fun siapkan(): Uri
  }

  var penuh = false // true = cover, false = contain
    set(v) {
      if (field != v) {
        field = v
        invalidate()
      }
    }
  var saatSiap: (lebar: Int, tinggi: Int) -> Unit = { _, _ -> }
  var saatGagal: (terlaluBesar: Boolean) -> Unit = {}
  var saatSibuk: (Boolean) -> Unit = {}

  /** Lama membaca petak terakhir, untuk uji. */
  @Volatile var lamaBaca = 0L
    private set

  private var penyedia: Penyedia? = null
  private var utas: ExecutorService? = null
  private var sesi = 0
  private var pembaca: PembacaGambar? = null
  private var dasar: Petak? = null
  private var bagian: Petak? = null
  @Volatile private var diminta: Rencana? = null
  @Volatile private var jatah = PembacaGambar.jatah(context)
  private var sisiMaks = 4096
  private var skalaLalu = 0.0
  private var sibuk = false
  private var tepat = false // satu piksel gambar = satu piksel layar
  private val cat = Paint(Paint.FILTER_BITMAP_FLAG)
  private val catTepat = Paint().apply { isFilterBitmap = false }
  private val keLayar = Matrix()
  private val balik = Matrix()
  private val kotakF = RectF()
  private val sebelumGambar = ViewTreeObserver.OnPreDrawListener {
    periksa()
    true
  }
  private val periksaLagi = Runnable { periksa(tenang = true) }

  fun muat(p: Penyedia?) {
    lepas()
    penyedia = p
    if (isAttachedToWindow) mulai()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(sebelumGambar)
    context.applicationContext.registerComponentCallbacks(this)
    if (utas == null) mulai()
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(sebelumGambar)
    context.applicationContext.unregisterComponentCallbacks(this)
    lepas()
    super.onDetachedFromWindow()
  }

  private fun mulai() {
    val p = penyedia ?: return
    val ini = ++sesi
    val kerja = Executors.newSingleThreadExecutor { Thread(it, "reeloff-gambar").apply { priority = 4 } }
    utas = kerja
    val layar = resources.displayMetrics
    val lebarKotak = if (width > 0) width else layar.widthPixels
    val tinggiKotak = if (height > 0) height else layar.heightPixels
    val pasPenuh = penuh
    kerja.execute {
      var baru: PembacaGambar? = null
      try {
        val b = PembacaGambar.buka(context, p.siapkan())
        baru = b
        val utuh = Kotak(0, 0, b.lebarMentah, b.tinggiMentah)
        val rasio = 1.0 / pas(b.lebar, b.tinggi, lebarKotak, tinggiKotak, pasPenuh)
        val r = HitungGambar.bagian(
          utuh, b.lebarMentah, b.tinggiMentah, HitungGambar.cuplikan(rasio), 0.0, jatah / 2, 4096
        )
        val petak = Petak(utuh, r.cuplikan, b.baca(utuh, r.cuplikan, grafis))
        petak.gambar.setHasMipMap(true)
        post {
          if (ini != sesi) {
            tutup(b)
            return@post
          }
          pembaca = b
          dasar = petak
          invalidate()
          // Setelah benar-benar tampil, supaya pratinjau di belakangnya baru dilepas saat aman.
          postOnAnimation { postOnAnimation { if (ini == sesi) saatSiap(b.lebar, b.tinggi) } }
        }
      } catch (e: Throwable) {
        baru?.tutup()
        val besar = e is PembacaGambar.TerlaluBesar || e is OutOfMemoryError
        post { if (ini == sesi) saatGagal(besar) }
      }
    }
  }

  /** Melepas memori dan file. Unduhan dibatalkan oleh pemilik [Penyedia]. */
  fun lepas() {
    sesi++
    removeCallbacks(periksaLagi)
    utas?.shutdownNow()
    pembaca?.let(::tutup)
    utas = null
    pembaca = null
    dasar = null
    bagian = null
    diminta = null
    skalaLalu = 0.0
    tandai(false)
    invalidate()
  }

  /** Menutup menunggu pembacaan yang sedang berjalan, jadi tidak boleh di utas utama. */
  private fun tutup(b: PembacaGambar) = Thread(b::tutup, "reeloff-gambar-tutup").start()

  private fun tandai(v: Boolean) {
    if (sibuk == v) return
    sibuk = v
    saatSibuk(v)
  }

  private fun pas(w: Int, h: Int, kw: Int, kh: Int, penuh: Boolean): Double {
    val x = kw.toDouble() / w
    val y = kh.toDouble() / h
    return if (penuh) max(x, y) else min(x, y)
  }

  /** Matriks dari kanvas ini ke layar, termasuk transform semua induknya. */
  private fun hitungKeLayar(): View {
    keLayar.reset()
    var v: View = this
    while (true) {
      keLayar.postConcat(v.matrix)
      keLayar.postTranslate(v.left.toFloat(), v.top.toFloat())
      val induk = v.parent as? View ?: return v
      keLayar.postTranslate(-induk.scrollX.toFloat(), -induk.scrollY.toFloat())
      v = induk
    }
  }

  /** Apakah yang terlihat sudah cukup tajam? Bila belum, minta petak baru. */
  private fun periksa(tenang: Boolean = false) {
    val b = pembaca ?: return
    val d = dasar ?: return
    if (width == 0 || height == 0) return
    val akar = hitungKeLayar()
    val v = FloatArray(9).also(keLayar::getValues)
    val skala = sqrt(abs(v[0].toDouble() * v[4] - v[1].toDouble() * v[3]))
    if (skala <= 0 || !keLayar.invert(balik)) return

    // Selama dicubit, tunggu skalanya berhenti sebentar.
    val berubah = abs(skala - skalaLalu) > skalaLalu * 0.002
    skalaLalu = skala
    if (berubah && !tenang) {
      removeCallbacks(periksaLagi)
      postDelayed(periksaLagi, 80)
      return
    }

    val f = pas(b.lebar, b.tinggi, width, height, penuh)
    val rasio = 1.0 / (f * skala)
    val cuplikan = HitungGambar.cuplikan(rasio)
    if ((abs(rasio - 1) < 0.001) != tepat) {
      tepat = !tepat
      invalidate()
    }
    if (cuplikan >= d.cuplikan) {
      if (bagian != null && rasio > d.cuplikan) lepasBagian()
      diminta = null
      tandai(false)
      return
    }

    // Bagian yang terlihat, dari layar ke piksel file.
    kotakF.set(0f, 0f, akar.width.toFloat(), akar.height.toFloat())
    balik.mapRect(kotakF)
    if (!kotakF.intersect(0f, 0f, width.toFloat(), height.toFloat())) return
    kotakF.offset(-((width - b.lebar * f) / 2).toFloat(), -((height - b.tinggi * f) / 2).toFloat())
    val balikF = Matrix().apply { setScale(f.toFloat(), f.toFloat()); preConcat(b.keTampil) }
    if (!balikF.invert(balikF)) return
    balikF.mapRect(kotakF)
    val lihat = Kotak(
      floor(kotakF.left).toInt().coerceIn(0, b.lebarMentah),
      floor(kotakF.top).toInt().coerceIn(0, b.tinggiMentah),
      ceil(kotakF.right).toInt().coerceIn(0, b.lebarMentah),
      ceil(kotakF.bottom).toInt().coerceIn(0, b.tinggiMentah),
    )
    if (lihat.lebar <= 0 || lihat.tinggi <= 0) return
    bagian?.let { if (it.cuplikan <= cuplikan && it.kotak.memuat(lihat)) return tandai(false) }
    diminta?.let { if (it.cuplikan <= cuplikan && it.kotak.memuat(lihat)) return }

    // Gambar yang lambat dibaca (PNG besar) diberi pinggiran lebih lebar supaya jarang membaca ulang.
    val lebih = if (lamaBaca > 1000) 1.0 else if (lamaBaca > 350) 0.6 else 0.25
    minta(b, HitungGambar.bagian(lihat, b.lebarMentah, b.tinggiMentah, cuplikan, lebih, jatah, sisiMaks))
  }

  private fun minta(b: PembacaGambar, r: Rencana) {
    val ini = sesi
    diminta = r
    tandai(true)
    utas?.execute {
      if (diminta !== r) return@execute // sudah ada yang lebih baru
      val awal = SystemClock.elapsedRealtime()
      val petak = try {
        Petak(r.kotak, r.cuplikan, b.baca(r.kotak, r.cuplikan, grafis))
      } catch (_: OutOfMemoryError) {
        jatah = max(16L shl 20, jatah / 2)
        null
      } catch (_: Exception) {
        null
      }
      lamaBaca = SystemClock.elapsedRealtime() - awal
      post {
        if (ini != sesi) return@post
        val terakhir = diminta === r
        if (terakhir) diminta = null
        if (petak != null) {
          val lama = bagian
          bagian = petak
          invalidate()
          if (lama != null) postOnAnimation { postOnAnimation { lama.gambar.recycle() } }
        }
        if (terakhir) tandai(false)
      }
    }
  }

  private fun lepasBagian() {
    bagian = null
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    val b = pembaca ?: return
    val d = dasar ?: return
    if (canvas.isHardwareAccelerated) sisiMaks = min(canvas.maximumBitmapWidth, canvas.maximumBitmapHeight)
    val f = pas(b.lebar, b.tinggi, width, height, penuh).toFloat()
    canvas.save()
    canvas.clipRect(0, 0, width, height)
    canvas.translate((width - b.lebar * f) / 2, (height - b.tinggi * f) / 2)
    canvas.scale(f, f)
    canvas.concat(b.keTampil)
    val p = bagian
    if (p != null && d.gambar.hasAlpha()) {
      // Gambar transparan: petak tidak boleh menumpuk di atas dasarnya.
      canvas.save()
      @Suppress("DEPRECATION")
      if (android.os.Build.VERSION.SDK_INT >= 26) canvas.clipOutRect(p.tujuan)
      else canvas.clipRect(p.tujuan, android.graphics.Region.Op.DIFFERENCE)
      gambar(canvas, d)
      canvas.restore()
    } else {
      gambar(canvas, d)
    }
    if (p != null) gambar(canvas, p)
    canvas.restore()
  }

  /** Pada 1:1 piksel ditampilkan apa adanya; selain itu dihaluskan. */
  private fun gambar(canvas: Canvas, p: Petak) =
    canvas.drawBitmap(p.gambar, null as Rect?, p.tujuan, if (tepat && p.cuplikan == 1) catTepat else cat)

  // ---------- memori ----------

  override fun onTrimMemory(level: Int) {
    if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
      if (level < ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) jatah = max(16L shl 20, jatah / 2)
      lepasBagian()
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super<View>.onConfigurationChanged(newConfig)
  }

  @Deprecated("Diganti onTrimMemory")
  override fun onLowMemory() = onTrimMemory(ComponentCallbacks2.TRIM_MEMORY_COMPLETE)
}
