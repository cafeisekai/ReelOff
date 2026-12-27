package uji

import android.os.ParcelFileDescriptor
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import expo.modules.reelofffiles.LayananUnduh
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import uji.gambar.Layar

/** Layanan unduhan benar-benar menjadi layanan depan, bertahan di latar, lalu berhenti bersih. */
@RunWith(AndroidJUnit4::class)
class UjiLayanan {
  private val alat = InstrumentationRegistry.getInstrumentation()
  private val konteks = alat.targetContext

  private fun perintah(p: String) =
    ParcelFileDescriptor.AutoCloseInputStream(alat.uiAutomation.executeShellCommand(p)).bufferedReader().readText()

  private fun berjalan() = "isForeground=true" in perintah("dumpsys activity services ${konteks.packageName}")

  private fun tunggu(harap: Boolean): Boolean {
    repeat(50) {
      if (berjalan() == harap) return true
      Thread.sleep(100)
    }
    return false
  }

  @Test fun hidup_selama_mengunduh() {
    ActivityScenario.launch(Layar::class.java).use {
      LayananUnduh.tampilkan(konteks, "Mengunduh 0/1 file", "Uji", 10)
      assertTrue(tunggu(true))
      perintah("input keyevent KEYCODE_HOME")
      Thread.sleep(1500)
      LayananUnduh.tampilkan(konteks, "Mengunduh 0/1 file", "Uji", 60)
      assertTrue(berjalan())
      LayananUnduh.selesai(konteks)
      assertTrue(tunggu(false))
      Thread.sleep(500)
      assertFalse(berjalan())
    }
  }

  @Test fun selesai_sebelum_layanan_sempat_mulai() {
    ActivityScenario.launch(Layar::class.java).use {
      LayananUnduh.tampilkan(konteks, "Mengunduh", "Uji", 0)
      LayananUnduh.selesai(konteks)
      Thread.sleep(7000) // Android mematikan aplikasi bila janji layanan depannya tidak ditepati
      assertFalse(berjalan())
    }
  }
}
