package expo.modules.reelofffiles

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File

/** Tampilan React Native untuk [KanvasGambar]: gambar asli dari internet atau dari HP. */
@SuppressLint("ViewConstructor")
class GambarAsliView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onReady by EventDispatcher<Map<String, Any>>()
  private val onProgress by EventDispatcher<Map<String, Any>>()
  private val onBusy by EventDispatcher<Map<String, Any>>()
  private val onFailed by EventDispatcher<Map<String, Any>>()

  private val kanvas = KanvasGambar(context).apply {
    saatSiap = { w, h -> onReady(mapOf("width" to w, "height" to h)) }
    saatGagal = { besar -> onFailed(mapOf("tooLarge" to besar)) }
    saatSibuk = { onBusy(mapOf("busy" to it)) }
  }
  private var alamat: String? = null
  private var unduhan: SimpananGambar.Unduhan? = null

  init {
    addView(kanvas)
  }

  fun setAlamat(baru: String?) {
    if (baru == alamat) return
    alamat = baru
    unduhan?.close()
    kanvas.muat(if (baru.isNullOrEmpty()) null else KanvasGambar.Penyedia { siapkan(baru) })
  }

  fun setPenuh(v: Boolean) {
    kanvas.penuh = v
  }

  private fun siapkan(url: String): Uri {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") return uri
    val u = SimpananGambar.Unduhan().also { unduhan = it }
    val sejajar = if (SumberSejajar.milikIa(uri)) SumberSejajar.sambungan else 1
    val file = simpanan(context).ambil(url, sejajar, u) { ada, total ->
      post { onProgress(mapOf("loaded" to ada.toDouble(), "total" to total.toDouble())) }
    }
    return Uri.fromFile(file)
  }

  override fun onDetachedFromWindow() {
    unduhan?.close()
    super.onDetachedFromWindow()
  }

  fun lepas() {
    unduhan?.close()
    kanvas.lepas()
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = kanvas.layout(0, 0, r - l, b - t)

  companion object {
    private var satu: SimpananGambar? = null

    @Synchronized
    fun simpanan(context: Context) = satu
      ?: SimpananGambar(File(context.cacheDir, SimpananGambar.NAMA), SumberSejajar.klien).also { satu = it }
  }
}
