package expo.modules.reelofffiles

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.FileProvider
import java.io.File
import java.security.MessageDigest
import java.util.UUID

class Refused(val code: String, message: String) : Exception(message)

/** Null = terpasang; selain itu kode kegagalan (lihat src/features/update/alur.js) dan pesannya. */
typealias Hasil = (code: String?, message: String?) -> Unit

/**
 * Memeriksa APK pembaruan lalu memasangnya lewat PackageInstaller. File APK tidak pernah dihapus
 * di sini: pemindaian Play Protect bisa menggagalkan pemasangan, dan file yang sama dipakai lagi.
 */
class ApkInstaller(private val context: Context, private val activity: () -> Activity?) {
  // Nama acak: aplikasi lain tidak bisa memalsukan status di Android lama.
  private val action = "${context.packageName}.INSTALL.${UUID.randomUUID()}"
  private var pending: Hasil? = null
  private var sessionId = -1
  private val installer get() = context.packageManager.packageInstaller
  private var receiver: BroadcastReceiver? = null

  /** Boleh dipanggil lagi selama yang lama masih menunggu; yang lama dilepas. */
  fun install(path: String, sha256: String, hasil: Hasil) {
    val lama = synchronized(this) { pending.also { pending = hasil; sessionId = -1 } }
    lama?.invoke("REPLACED", "Diganti pemasangan baru")
    Thread {
      try {
        val apk = File(path)
        verify(apk, sha256)
        tidy(semua = true)
        commit(apk, hasil)
      } catch (e: Refused) {
        finish(hasil, e.code, e.message)
      } catch (e: Exception) {
        finish(hasil, if (e.message.orEmpty().contains("space", true)) "STORAGE" else "FAILED", e.message)
      }
    }.start()
  }

  /**
   * Membuang sesi pemasangan yang tertinggal; tiap sesi menyimpan satu salinan APK. Saat aplikasi
   * baru dibuka, sesi yang sudah diserahkan ke sistem kurang dari sejam lalu dibiarkan, karena
   * mungkin masih dipindai.
   */
  fun tidy(semua: Boolean = false) {
    val jam = System.currentTimeMillis() - 3_600_000
    for (s in installer.mySessions) {
      val berjalan = Build.VERSION.SDK_INT >= 30 && s.isCommitted && s.createdMillis > jam
      if (!semua && berjalan) continue
      try {
        installer.abandonSession(s.sessionId)
      } catch (_: Exception) {
        // sudah selesai atau hilang
      }
    }
  }

  /** Pemasang bawaan sistem, cadangan bila cara biasa gagal terus. */
  fun openSystem(path: String, authority: String) {
    val uri = FileProvider.getUriForFile(context, authority, File(path))
    val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(view)
  }

  fun dispose() {
    synchronized(this) {
      receiver?.let { context.unregisterReceiver(it) }
      receiver = null
      pending = null
    }
  }

  private fun finish(hasil: Hasil, code: String?, message: String? = null) {
    synchronized(this) {
      if (pending !== hasil) return
      pending = null
    }
    hasil(code, message)
  }

  /** Melempar [Refused] bila APK tidak boleh menggantikan aplikasi ini. */
  fun verify(apk: File, sha256: String) {
    if (!apk.isFile) throw Refused("MISSING", "File pembaruan tidak ada")
    val digest = MessageDigest.getInstance("SHA-256")
    apk.inputStream().use { input ->
      val buffer = ByteArray(1 shl 16)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        digest.update(buffer, 0, n)
      }
    }
    val actual = digest.digest().joinToString("") { "%02x".format(it) }
    if (!actual.equals(sha256.trim(), ignoreCase = true)) throw Refused("SHA256", "SHA-256 tidak cocok")

    val pm = context.packageManager
    val next = pm.getPackageArchiveInfo(apk.absolutePath, signatureFlags())
      ?: throw Refused("UNREADABLE", "APK tidak bisa dibaca")
    if (next.packageName != context.packageName) throw Refused("PACKAGE", "Nama paket berbeda")
    val current = pm.getPackageInfo(context.packageName, signatureFlags())
    if (versionOf(next) <= versionOf(current)) throw Refused("VERSION", "Versi tidak lebih baru")
    val mine = signersOf(current)
    if (mine.isEmpty() || signersOf(next) != mine) throw Refused("SIGNATURE", "Tanda tangan berbeda")
  }

  @Suppress("DEPRECATION")
  private fun signatureFlags() =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      // Sebagian Android 9 tidak mengisi signingInfo untuk file APK; minta cara lama juga.
      PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_SIGNATURES
    } else {
      PackageManager.GET_SIGNATURES
    }

  @Suppress("DEPRECATION")
  private fun versionOf(info: PackageInfo) =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()

  @Suppress("DEPRECATION")
  private fun signersOf(info: PackageInfo): Set<String> {
    val modern = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.signingInfo?.apkContentsSigners
    } else {
      null
    }
    return (modern ?: info.signatures)?.map { it.toCharsString() }?.toSet() ?: emptySet()
  }

  private fun commit(apk: File, hasil: Hasil) {
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    params.setSize(apk.length())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    synchronized(this) {
      if (pending !== hasil) {
        installer.abandonSession(id)
        return
      }
      sessionId = id
      listen()
    }
    try {
      installer.openSession(id).use { session ->
        session.openWrite("base.apk", 0, apk.length()).use { out ->
          apk.inputStream().use { it.copyTo(out, 1 shl 16) }
          session.fsync(out)
        }
        // Mutable: sistem menambahkan status. setPackage membuatnya eksplisit (wajib Android 14).
        val status = Intent(action).setPackage(context.packageName)
        var flags = PendingIntent.FLAG_UPDATE_CURRENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags = flags or PendingIntent.FLAG_MUTABLE
        session.commit(PendingIntent.getBroadcast(context, id, status, flags).intentSender)
      }
    } catch (e: Exception) {
      // Hanya sesi sendiri: percobaan yang lebih baru mungkin sudah berjalan.
      try {
        installer.abandonSession(id)
      } catch (_: Exception) {
        // sudah hilang
      }
      throw e
    }
  }

  private fun listen() {
    if (receiver != null) return
    val next = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) = onStatus(intent)
    }
    val filter = IntentFilter(action)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(next, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      context.registerReceiver(next, filter)
    }
    receiver = next
  }

  private fun onStatus(intent: Intent) {
    val hasil = synchronized(this) {
      if (intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != sessionId) return
      pending
    } ?: return
    val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
    val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
    when (status) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        @Suppress("DEPRECATION")
        val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
        try {
          requireNotNull(confirm)
          val screen = activity()
          if (screen != null) {
            screen.startActivity(confirm)
          } else {
            context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          }
        } catch (e: Exception) {
          finish(hasil, "FAILED", e.message)
        }
      }
      // Saat memperbarui diri sendiri proses biasanya sudah mati sebelum sampai di sini.
      PackageInstaller.STATUS_SUCCESS -> finish(hasil, null)
      PackageInstaller.STATUS_FAILURE_ABORTED -> finish(hasil, "CANCELLED", message)
      PackageInstaller.STATUS_FAILURE_BLOCKED -> finish(hasil, "BLOCKED", message)
      PackageInstaller.STATUS_FAILURE_STORAGE -> finish(hasil, "STORAGE", message)
      else -> finish(hasil, "FAILED", message)
    }
  }
}
