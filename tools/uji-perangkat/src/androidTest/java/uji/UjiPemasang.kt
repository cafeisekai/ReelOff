package uji

import android.app.Activity
import android.content.pm.PackageInstaller
import android.os.ParcelFileDescriptor
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import expo.modules.reelofffiles.ApkInstaller
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import uji.gambar.Layar
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

/** Pembaruan lewat dialog sistem sungguhan. Dijalankan satu per satu oleh jalankan.sh. */
@RunWith(AndroidJUnit4::class)
class UjiPemasang {
  private val alat = InstrumentationRegistry.getInstrumentation()
  private val konteks = alat.targetContext
  private val hp = UiDevice.getInstance(alat)
  private val hasil = LinkedBlockingQueue<String>()
  private val apk = File(konteks.filesDir, "pembaruan/ReelOFF-2.apk")
  private var layar: Activity? = null
  private lateinit var pemasang: ApkInstaller
  private lateinit var sha: String

  @Before fun siapkan() {
    assumeTrue(InstrumentationRegistry.getArguments().getString("pemasang") == "ya")
    apk.parentFile!!.mkdirs()
    val pipa = alat.uiAutomation.executeShellCommand("cat /data/local/tmp/baru.apk")
    ParcelFileDescriptor.AutoCloseInputStream(pipa).use { m -> apk.outputStream().use { m.copyTo(it) } }
    sha = MessageDigest.getInstance("SHA-256").digest(apk.readBytes()).joinToString("") { "%02x".format(it) }
    ActivityScenario.launch(Layar::class.java).onActivity { layar = it }
    pemasang = ApkInstaller(konteks) { layar }
  }

  private fun pasang(kunci: String = sha) =
    pemasang.install(apk.path, kunci) { kode, _ -> hasil.add(kode ?: "SUKSES") }

  private fun tunggu() = hasil.poll(30, TimeUnit.SECONDS)

  private fun tombol(nama: String): UiObject2 {
    val t = hp.wait(Until.findObject(By.text(Pattern.compile(nama, Pattern.CASE_INSENSITIVE))), 30_000)
    assertNotNull("Tombol $nama tidak tampil", t)
    return t
  }

  private fun sesi() = konteks.packageManager.packageInstaller.mySessions.size

  /** Sistem membuang sesi di latar, jadi ditunggu sebentar. */
  private fun sesiHabis() {
    val batas = System.currentTimeMillis() + 10_000
    while (sesi() > 0 && System.currentTimeMillis() < batas) Thread.sleep(200)
    assertEquals(0, sesi())
  }

  @Test fun dibatalkanLaluDiulang() {
    repeat(2) {
      pasang()
      tombol("cancel").click()
      assertEquals("CANCELLED", tunggu())
      assertTrue("APK harus tetap ada", apk.isFile)
    }
    // "Pasang lagi" selama dialog pertama masih terbuka.
    pasang()
    tombol("cancel")
    pasang()
    assertEquals("REPLACED", tunggu())
    assertTrue(apk.isFile)
    Thread.sleep(3000)
    assertTrue("Sesi menumpuk: ${sesi()}", sesi() <= 1)
    pemasang.tidy(semua = true)
    sesiHabis()
  }

  @Test fun sesiLamaDibuang() {
    val sistem = konteks.packageManager.packageInstaller
    repeat(3) {
      val p = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
      sistem.openSession(sistem.createSession(p)).use { s ->
        s.openWrite("x", 0, 1000).use { it.write(ByteArray(1000)) }
      }
    }
    assertEquals(3, sesi())
    pemasang.tidy()
    sesiHabis()
  }

  @Test fun fileRusakDitolak() {
    pasang("0".repeat(64))
    assertEquals("SHA256", tunggu())
    assertEquals(0, sesi())
  }

  @Test fun terpasang() {
    pasang()
    tombol("update|install").click()
    tunggu()
  }
}
