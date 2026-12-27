package expo.modules.reelofffiles

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

// Alat Android milik ReelOFF: menulis ke folder pilihan (expo-file-system menolak membuat
// file baru di luar folder aplikasi), membaca MediaStore, memasang pembaruan, dan menutup
// layar di recent apps.
class ReeloffFilesModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private var installer: ApkInstaller? = null
  private var cover: RecentsCover? = null

  private fun installer() = installer ?: ApkInstaller(context) { appContext.currentActivity }.also { installer = it }

  override fun definition() = ModuleDefinition {
    Name("ReeloffFiles")

    OnCreate {
      SumberSejajar.pasang()
      appContext.reactContext?.let { react ->
        cover = RecentsCover(react.applicationContext) { appContext.currentActivity }.also { it.register() }
      }
    }

    OnDestroy {
      cover?.unregister()
      cover = null
      installer?.dispose()
      installer = null
    }

    OnUserLeavesActivity {
      cover?.show(appContext.currentActivity)
    }

    // Sambungan bersamaan ke Internet Archive untuk video berikutnya; 1 = cara biasa.
    Function("setConnections") { jumlah: Int ->
      SumberSejajar.sambungan = jumlah.coerceIn(1, 12)
    }

    // Gambar asli (sampai 16K ke atas) yang dibaca per bagian.
    View(GambarAsliView::class) {
      Events("onReady", "onProgress", "onBusy", "onFailed")
      Prop("uri") { view: GambarAsliView, uri: String? -> view.setAlamat(uri) }
      Prop("fit") { view: GambarAsliView, fit: String? -> view.setPenuh(fit == "cover") }
      OnViewDestroys { view: GambarAsliView -> view.lepas() }
    }

    AsyncFunction("clearOriginals") Coroutine { ->
      withContext(Dispatchers.IO) { GambarAsliView.simpanan(context).kosongkan() }
    }

    Function("hasAllFilesAccess") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Environment.isExternalStorageManager()
      } else {
        Environment.getExternalStorageDirectory().canWrite()
      }
    }

    AsyncFunction("list") { dir: String ->
      File(dir).list()?.toList() ?: emptyList<String>()
    }

    AsyncFunction("moveFile") { fromUri: String, toPath: String ->
      val from = File(Uri.parse(fromUri).path ?: throw IOException("Alamat file tidak sah"))
      val to = File(toPath)
      val parent = to.parentFile
      if (parent != null && !parent.isDirectory && !parent.mkdirs()) {
        throw IOException("Folder tidak bisa dibuat: ${parent.path}")
      }
      from.copyTo(to, overwrite = true)
      from.delete()
      // Supaya langsung muncul di galeri.
      appContext.reactContext?.let {
        MediaScannerConnection.scanFile(it, arrayOf(to.absolutePath), null, null)
      }
      to.absolutePath
    }

    AsyncFunction("queryMedia") Coroutine { folders: List<String> ->
      withContext(Dispatchers.IO) { MediaQuery.run(context, folders) }
    }

    AsyncFunction("dirSize") Coroutine { path: String ->
      withContext(Dispatchers.IO) { sizeOf(File(plainPath(path))) }
    }

    // Kirim satu file media (content://) ke aplikasi lain.
    AsyncFunction("share") { uri: String, mime: String? ->
      val target = Uri.parse(uri)
      val send = Intent(Intent.ACTION_SEND).apply {
        type = mime ?: "*/*"
        putExtra(Intent.EXTRA_STREAM, target)
        clipData = ClipData.newRawUri("", target)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val chooser = Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      start(chooser)
    }

    AsyncFunction("installApk") { path: String, sha256: String, promise: Promise ->
      installer().install(plainPath(path), sha256) { code, message ->
        if (code == null) promise.resolve(null) else promise.reject(code, message ?: code, null)
      }
    }

    // Ditolak dengan kode yang sama seperti installApk, tanpa memasang.
    AsyncFunction("checkApk") { path: String, sha256: String ->
      try {
        installer().verify(File(plainPath(path)), sha256)
      } catch (e: Refused) {
        throw CodedException(e.code, e.message, null)
      }
    }

    AsyncFunction("tidyInstalls") { installer().tidy() }

    // Penyedia file milik expo-file-system.
    AsyncFunction("openApk") { path: String ->
      installer().openSystem(plainPath(path), "${context.packageName}.FileSystemFileProvider")
    }

    Function("canInstall") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()
    }

    Function("openInstallSettings") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
      } else {
        Intent(Settings.ACTION_SECURITY_SETTINGS)
      }
      try {
        start(intent)
      } catch (_: ActivityNotFoundException) {
        start(Intent(Settings.ACTION_SETTINGS))
      }
    }

    AsyncFunction("setPrivacy") { mode: String, posterPath: String? ->
      cover?.configure(mode, posterPath)
    }
  }

  private fun start(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun plainPath(path: String) =
    if (path.startsWith("file:")) Uri.parse(path).path ?: path else path

  // Tautan simbolik tidak diikuti.
  private fun sizeOf(root: File): Double {
    var total = 0L
    val stack = ArrayDeque<File>()
    stack.add(root)
    while (stack.isNotEmpty()) {
      val file = stack.removeLast()
      if (file.isFile) {
        total += file.length()
      } else {
        file.listFiles()?.forEach { child ->
          val link = child.canonicalFile.parentFile != child.parentFile?.canonicalFile
          if (!link) stack.add(child)
        }
      }
    }
    return total.toDouble()
  }
}
