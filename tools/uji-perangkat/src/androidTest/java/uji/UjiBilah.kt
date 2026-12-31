package uji

import android.app.Activity
import android.app.Dialog
import android.os.SystemClock
import android.view.View
import android.view.WindowInsets
import android.widget.FrameLayout
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import expo.modules.reelofffiles.BilahTersembunyi
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import uji.gambar.Layar

/** Bilah status dan garis gestur di layar penuh, yang di React Native adalah Dialog di atas Activity. */
@RunWith(AndroidJUnit4::class)
class UjiBilah {
  private val alat = InstrumentationRegistry.getInstrumentation()

  private fun <T> diUtama(kerja: () -> T): T {
    var hasil: T? = null
    alat.runOnMainSync { hasil = kerja() }
    @Suppress("UNCHECKED_CAST")
    return hasil as T
  }

  private fun buka(a: Activity, sembunyi: Boolean): Dialog = diUtama {
    Dialog(a, android.R.style.Theme_Black_NoTitleBar_Fullscreen).apply {
      setContentView(FrameLayout(a).apply { if (sembunyi) addView(BilahTersembunyi(a), 1, 1) })
      show()
      // Seperti ReactModalHostView: tepat setelah tampil, bilah disamakan dengan Activity (terlihat).
      window!!.insetsController!!.show(WindowInsets.Type.systemBars())
    }
  }

  private fun harus(apa: String, terlihat: Boolean, v: View) {
    val akhir = SystemClock.elapsedRealtime() + 8000
    fun kini() = diUtama { v.rootWindowInsets?.isVisible(WindowInsets.Type.navigationBars()) }
    while (kini() != terlihat && SystemClock.elapsedRealtime() < akhir) SystemClock.sleep(50)
    SystemClock.sleep(700) // tidak berubah lagi sesudahnya
    assertEquals(apa, terlihat, kini())
  }

  @Test fun sembunyi_selama_layar_penuh_dan_kembali_sesudahnya() {
    ActivityScenario.launch(Layar::class.java).use { adegan ->
      lateinit var a: Activity
      adegan.onActivity { a = it }
      harus("sebelum layar penuh", true, a.window.decorView)

      // Cara lama: tanpa penyembunyi, garisnya terlihat di atas video.
      val lama = buka(a, false)
      harus("layar penuh cara lama", true, lama.window!!.decorView)
      diUtama { lama.dismiss() }

      val penuh = buka(a, true)
      harus("layar penuh", false, penuh.window!!.decorView)

      val lembar = buka(a, true)
      harus("lembar di atas layar penuh", false, lembar.window!!.decorView)
      diUtama { lembar.dismiss() }

      harus("kembali ke layar penuh", false, penuh.window!!.decorView)

      alat.uiAutomation.executeShellCommand("cmd statusbar expand-notifications").close()
      SystemClock.sleep(1500)
      alat.uiAutomation.executeShellCommand("cmd statusbar collapse").close()
      harus("sesudah panel notifikasi", false, penuh.window!!.decorView)

      diUtama { penuh.dismiss() }
      harus("sesudah layar penuh ditutup", true, a.window.decorView)
    }
  }
}
