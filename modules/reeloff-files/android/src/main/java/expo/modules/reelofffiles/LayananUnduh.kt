package expo.modules.reelofffiles

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Layanan depan selama ada unduhan. Tanpa ini Android membekukan aplikasi beberapa saat setelah
 * layarnya ditutup dan unduhan berhenti. Pekerjaannya sendiri ada di [UnduhFile].
 */
class LayananUnduh : Service() {
  private var bangun: PowerManager.WakeLock? = null
  private var wifi: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  @Suppress("DEPRECATION")
  override fun onCreate() {
    super.onCreate()
    bangun = (getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ReelOFF:unduh").apply { setReferenceCounted(false) }
    wifi = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
      .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ReelOFF:unduh").apply { setReferenceCounted(false) }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // startForeground wajib dipanggil walau unduhannya keburu selesai.
    try {
      val jenis = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
      ServiceCompat.startForeground(this, NOMOR, terakhir ?: susun(this, "Mengunduh", "", 0), jenis)
      bangun?.acquire(6 * 60 * 60 * 1000L)
      wifi?.acquire()
      hidup = this
    } catch (_: Exception) {
      stopSelf() // jatah layanan hari ini habis (Android 15); unduhan tetap jalan selama aplikasi terbuka
    }
    if (terakhir == null) berhenti()
    return START_NOT_STICKY
  }

  override fun onTimeout(startId: Int, fgsType: Int) = berhenti()

  // Aplikasi disapu dari recent apps: prosesnya ikut mati, unduhan dilanjutkan saat dibuka lagi.
  override fun onTaskRemoved(rootIntent: Intent?) = berhenti()

  override fun onDestroy() {
    hidup = null
    bangun?.release()
    wifi?.release()
    super.onDestroy()
  }

  private fun berhenti() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  companion object {
    private const val SALURAN = "unduhan-berjalan"
    private const val NOMOR = 7302
    @Volatile private var hidup: LayananUnduh? = null
    @Volatile private var terakhir: Notification? = null
    @Volatile private var diminta = false

    @Synchronized
    fun tampilkan(context: Context, judul: String, isi: String, persen: Int) {
      val n = susun(context, judul, isi, persen)
      terakhir = n
      if (hidup != null) {
        manajer(context).notify(NOMOR, n)
      } else if (!diminta) {
        diminta = true
        try {
          val i = Intent(context, LayananUnduh::class.java)
          if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(i) else context.startService(i)
        } catch (_: Exception) {
          diminta = false // aplikasi sedang di latar: dicoba lagi pada laporan berikutnya
        }
      }
    }

    @Synchronized
    fun selesai(context: Context) {
      terakhir = null
      diminta = false
      hidup?.berhenti()
      manajer(context).cancel(NOMOR)
    }

    private fun manajer(context: Context) =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun susun(context: Context, judul: String, isi: String, persen: Int): Notification {
      if (Build.VERSION.SDK_INT >= 26) {
        manajer(context).createNotificationChannel(
          NotificationChannel(SALURAN, "Unduhan berjalan", NotificationManager.IMPORTANCE_LOW)
        )
      }
      val ikon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      val n = NotificationCompat.Builder(context, SALURAN)
        .setSmallIcon(if (ikon != 0) ikon else android.R.drawable.stat_sys_download)
        .setContentTitle(judul)
        .setContentText(isi)
        .setProgress(100, persen.coerceIn(0, 100), persen < 0)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        val bendera = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        n.setContentIntent(PendingIntent.getActivity(context, 1, it, bendera))
      }
      return n.build()
    }
  }
}
