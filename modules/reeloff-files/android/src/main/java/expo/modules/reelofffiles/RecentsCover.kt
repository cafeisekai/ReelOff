package expo.modules.reelofffiles

import android.app.Activity
import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.inspector.WindowInspector
import android.widget.FrameLayout
import android.widget.ImageView
import java.util.WeakHashMap

private const val TAG = "reeloff-cover"
private const val SMALL = 32
private const val FOCUS_CHECK_MS = 80L

// Lapisan kedap di atas seluruh isi layar saat aplikasi ditinggalkan, supaya pratinjau di
// recent apps tidak memperlihatkan isinya. Gambarnya disiapkan lebih dulu di memori.
// Bukan FLAG_SECURE: tangkapan layar tetap bisa.
//
// Dengan gestur, sistem memotret layar sebelum onPause. Karena itu lapisan juga dipasang begitu
// tidak ada lagi window aplikasi ini yang memegang fokus (Android 10 ke atas).
class RecentsCover(private val context: Context, private val activity: () -> Activity?) :
  Application.ActivityLifecycleCallbacks {
  private val main = Handler(Looper.getMainLooper())

  // Hanya disentuh di thread utama.
  private var mode = "show"
  private var picture: Bitmap? = null
  private val covers = mutableListOf<View>()
  private var resumed = false
  private val watched = WeakHashMap<View, ViewTreeObserver.OnWindowFocusChangeListener>()
  private val focusCheck = object : Runnable {
    override fun run() {
      main.removeCallbacks(this)
      if (!resumed || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
      val windows = WindowInspector.getGlobalWindowViews()
      windows.forEach { watch(it) }
      if (windows.any { it.hasWindowFocus() }) {
        hide()
      } else {
        show(activity())
        // Dialog milik sendiri bisa mendapat fokus belakangan; periksa sampai fokusnya kembali.
        main.postDelayed(this, FOCUS_CHECK_MS)
      }
    }
  }

  fun register() {
    (context as? Application)?.registerActivityLifecycleCallbacks(this)
  }

  fun unregister() {
    (context as? Application)?.unregisterActivityLifecycleCallbacks(this)
    main.post {
      main.removeCallbacks(focusCheck)
      watched.forEach { (root, listener) ->
        if (root.viewTreeObserver.isAlive) root.viewTreeObserver.removeOnWindowFocusChangeListener(listener)
      }
      watched.clear()
      hide()
    }
  }

  /** Dipanggil di thread latar: gambar disiapkan di sini, dipasang di thread utama. */
  fun configure(next: String, posterPath: String?) {
    val wanted = if (next == "blank" && Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) "blur" else next
    val bitmap = if (wanted == "blur" && !posterPath.isNullOrEmpty()) prepare(posterPath) else null
    main.post {
      mode = wanted
      picture = bitmap
      covers.forEach { paint(it) }
      if (wanted != "blur") hide()
      // Modul bisa siap sesudah layar pertama tampil: mulai mengawasi dari sini juga.
      activity()?.let {
        resumed = it.hasWindowFocus() || resumed
        watch(it.window.decorView)
      }
      apply(activity())
    }
  }

  private fun apply(screen: Activity?) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      screen?.setRecentsScreenshotEnabled(mode != "blank")
    }
  }

  fun show(screen: Activity?) {
    if (mode != "blur" || screen == null) return
    val roots = mutableListOf<View>(screen.window.decorView)
    // Modal (layar penuh, lembar bawah) adalah window terpisah di atas window utama.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      WindowInspector.getGlobalWindowViews().forEach { if (it !in roots) roots.add(it) }
    }
    roots.forEach { root ->
      if (root !is ViewGroup) return@forEach
      try {
        val existing = root.findViewWithTag<View>(TAG)
        val cover = existing ?: create(root.context).also {
          root.addView(it, ViewGroup.LayoutParams(-1, -1))
          covers.add(it)
        }
        cover.visibility = View.VISIBLE
        cover.bringToFront()
      } catch (_: Exception) {
        // window yang menolak anak baru dilewati
      }
    }
  }

  private fun watch(root: View) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || watched.containsKey(root)) return
    val listener = ViewTreeObserver.OnWindowFocusChangeListener { focused ->
      main.removeCallbacks(focusCheck)
      // Beri waktu sebentar: bisa jadi fokusnya pindah ke lembar atau dialog aplikasi ini.
      if (focused) focusCheck.run() else main.postDelayed(focusCheck, FOCUS_CHECK_MS)
    }
    root.viewTreeObserver.addOnWindowFocusChangeListener(listener)
    watched[root] = listener
  }

  private fun hide() {
    covers.forEach { (it.parent as? ViewGroup)?.removeView(it) }
    covers.clear()
  }

  private fun create(ctx: Context): View {
    val frame = FrameLayout(ctx)
    frame.tag = TAG
    frame.elevation = 10000f
    frame.outlineProvider = null
    frame.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    val image = ImageView(ctx)
    image.scaleType = ImageView.ScaleType.CENTER_CROP
    frame.addView(image, FrameLayout.LayoutParams(-1, -1))
    paint(frame)
    return frame
  }

  private fun paint(cover: View) {
    val frame = cover as? FrameLayout ?: return
    val image = frame.getChildAt(0) as? ImageView ?: return
    frame.setBackgroundColor(if (picture == null) Color.DKGRAY else Color.BLACK)
    image.setImageBitmap(picture)
  }

  // Perkecil ke ±32 px, haluskan, perbesar.
  private fun prepare(source: String): Bitmap? = try {
    decode(source)?.let { full ->
      val height = (SMALL * full.height / full.width).coerceIn(1, SMALL * 3)
      val small = Bitmap.createScaledBitmap(full, SMALL, height, true)
      Bitmap.createScaledBitmap(blur(blur(small)), SMALL * 8, height * 8, true)
    }
  } catch (_: Exception) {
    null
  } catch (_: OutOfMemoryError) {
    null
  }

  private fun decode(source: String): Bitmap? {
    if (source.startsWith("content:")) {
      val uri = Uri.parse(source)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        return context.contentResolver.loadThumbnail(uri, Size(SMALL * 4, SMALL * 4), null)
      }
      // Android lama: hanya gambar; video memakai warna polos.
      val options = sampled { opts -> context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) } }
      return context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
    }
    val path = if (source.startsWith("file:")) Uri.parse(source).path ?: return null else source
    return BitmapFactory.decodeFile(path, sampled { BitmapFactory.decodeFile(path, it) })
  }

  private fun sampled(bounds: (BitmapFactory.Options) -> Unit): BitmapFactory.Options {
    val probe = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    bounds(probe)
    var sample = 1
    while (probe.outWidth / (sample * 2) >= SMALL * 2) sample *= 2
    return BitmapFactory.Options().apply { inSampleSize = sample }
  }

  // Rata-rata 5 x 5; cukup untuk gambar sekecil ini.
  private fun blur(source: Bitmap): Bitmap {
    val w = source.width
    val h = source.height
    val input = IntArray(w * h)
    source.getPixels(input, 0, w, 0, 0, w, h)
    val output = IntArray(w * h)
    for (y in 0 until h) {
      for (x in 0 until w) {
        var r = 0
        var g = 0
        var b = 0
        var n = 0
        for (dy in -2..2) {
          for (dx in -2..2) {
            val p = input[(y + dy).coerceIn(0, h - 1) * w + (x + dx).coerceIn(0, w - 1)]
            r += Color.red(p)
            g += Color.green(p)
            b += Color.blue(p)
            n++
          }
        }
        output[y * w + x] = Color.argb(255, r / n, g / n, b / n)
      }
    }
    return Bitmap.createBitmap(output, w, h, Bitmap.Config.ARGB_8888)
  }

  private fun leave(activity: Activity) {
    resumed = false
    main.removeCallbacks(focusCheck)
    show(activity)
  }

  override fun onActivityPrePaused(activity: Activity) = leave(activity)
  override fun onActivityPaused(activity: Activity) = leave(activity)
  override fun onActivityResumed(activity: Activity) {
    resumed = true
    hide()
    apply(activity)
    watch(activity.window.decorView)
  }
  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
  override fun onActivityStarted(activity: Activity) {}
  override fun onActivityStopped(activity: Activity) {}
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
  override fun onActivityDestroyed(activity: Activity) {}
}
