package expo.modules.reelofffiles

import android.content.Context
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController

/**
 * Tampilan kosong yang menyembunyikan bilah status dan garis gestur di jendela tempat ia dipasang.
 *
 * Layar penuh memakai Modal, yaitu jendela tersendiri, dan Android mengatur bilahnya per jendela. Karena itu
 * tampilan ini ditaruh di dalam jendelanya, bukan diatur dari Activity. Begitu jendelanya ditutup, bilah
 * kembali mengikuti jendela di bawahnya. Mengusap dari tepi menampilkan bilah sebentar.
 */
class BilahTersembunyi(context: Context) : View(context) {
  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    sembunyikan()
  }

  /** Bilah bisa muncul lagi setelah panel notifikasi, lembar lain, atau aplikasi lain ditutup. */
  override fun onWindowFocusChanged(ada: Boolean) {
    super.onWindowFocusChanged(ada)
    if (ada) sembunyikan()
  }

  private fun sembunyikan() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val pengatur = windowInsetsController ?: return
      pengatur.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      pengatur.hide(WindowInsets.Type.systemBars())
    } else {
      @Suppress("DEPRECATION")
      rootView.systemUiVisibility = rootView.systemUiVisibility or
        SYSTEM_UI_FLAG_IMMERSIVE_STICKY or SYSTEM_UI_FLAG_HIDE_NAVIGATION or SYSTEM_UI_FLAG_FULLSCREEN or
        SYSTEM_UI_FLAG_LAYOUT_STABLE or SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
    }
  }
}
