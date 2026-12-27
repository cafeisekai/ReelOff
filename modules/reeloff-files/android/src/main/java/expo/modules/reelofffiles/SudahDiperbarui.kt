package expo.modules.reelofffiles

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import java.io.File

/**
 * Dipanggil Android tepat setelah versi baru menggantikan yang lama, walau aplikasi belum dibuka.
 * Versi lama sudah dibuang sistem; di sini APK yang tadi diunduh ikut dibuang, lalu pemakai diberi
 * tahu, karena aplikasinya ditutup saat pemasangan.
 */
class SudahDiperbarui : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    // Tempat sekarang, dan tempat yang dipakai sampai versi 3.3.
    File(context.filesDir, FOLDER).deleteRecursively()
    File(context.cacheDir, FOLDER).deleteRecursively()
    try {
      beriTahu(context)
    } catch (_: Exception) {
      // tanpa izin notifikasi
    }
  }

  private fun beriTahu(context: Context) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) {
      nm.createNotificationChannel(
        NotificationChannel(FOLDER, "Pembaruan aplikasi", NotificationManager.IMPORTANCE_DEFAULT)
      )
    }
    val nama = context.applicationInfo.loadLabel(context.packageManager)
    val ikon = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    val n = NotificationCompat.Builder(context, FOLDER)
      .setSmallIcon(if (ikon != 0) ikon else context.applicationInfo.icon)
      .setContentTitle("$nama sudah diperbarui")
      .setContentText("Ketuk untuk membukanya.")
      .setAutoCancel(true)
    context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      val bendera = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      n.setContentIntent(PendingIntent.getActivity(context, 0, it, bendera))
    }
    nm.notify(7301, n.build())
  }

  companion object {
    const val FOLDER = "pembaruan"
  }
}
