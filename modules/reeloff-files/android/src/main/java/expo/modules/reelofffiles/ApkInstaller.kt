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
import expo.modules.kotlin.Promise
import java.io.File
import java.security.MessageDigest
import java.util.UUID

private class Refused(val code: String, message: String) : Exception(message)

// Memeriksa APK pembaruan lalu memasangnya lewat PackageInstaller.
class ApkInstaller(private val context: Context, private val activity: () -> Activity?) {
  // Nama acak: aplikasi lain tidak bisa memalsukan status di Android lama.
  private val action = "${context.packageName}.INSTALL.${UUID.randomUUID()}"
  private var pending: Promise? = null
  private var sessionId = -1
  private var receiver: BroadcastReceiver? = null

  fun install(path: String, sha256: String, promise: Promise) {
    synchronized(this) {
      pending?.reject("CANCELLED", "Diganti pemasangan baru", null)
      pending = promise
      abandon()
    }
    Thread {
      try {
        val apk = File(path)
        try {
          verify(apk, sha256)
        } catch (e: Refused) {
          apk.delete()
          throw e
        }
        commit(apk, promise)
      } catch (e: Refused) {
        finish(promise, e.code, e.message)
      } catch (e: Exception) {
        finish(promise, "FAILED", e.message)
      }
    }.start()
  }

  fun dispose() {
    synchronized(this) {
      receiver?.let { context.unregisterReceiver(it) }
      receiver = null
      pending = null
    }
  }

  private fun finish(promise: Promise, code: String?, message: String? = null) {
    synchronized(this) {
      if (pending !== promise) return
      pending = null
    }
    if (code == null) promise.resolve(null) else promise.reject(code, message ?: code, null)
  }

  private fun abandon() {
    if (sessionId < 0) return
    try {
      context.packageManager.packageInstaller.abandonSession(sessionId)
    } catch (_: Exception) {
      // sudah selesai atau hilang
    }
    sessionId = -1
  }

  private fun verify(apk: File, sha256: String) {
    if (!apk.isFile) throw Refused("FAILED", "File pembaruan tidak ada")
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
      ?: throw Refused("FAILED", "APK tidak bisa dibaca")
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

  private fun commit(apk: File, promise: Promise) {
    val installer = context.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    params.setSize(apk.length())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    synchronized(this) {
      if (pending !== promise) {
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
      synchronized(this) { abandon() }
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
    val promise = synchronized(this) {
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
          finish(promise, "FAILED", e.message)
        }
      }
      // Saat memperbarui diri sendiri proses biasanya sudah mati sebelum sampai di sini.
      PackageInstaller.STATUS_SUCCESS -> finish(promise, null)
      PackageInstaller.STATUS_FAILURE_ABORTED -> finish(promise, "CANCELLED", message)
      else -> finish(promise, "FAILED", message)
    }
  }
}
