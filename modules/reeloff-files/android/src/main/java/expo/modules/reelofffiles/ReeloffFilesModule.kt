package expo.modules.reelofffiles

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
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
import java.util.concurrent.ConcurrentHashMap

// Alat Android milik ReelOFF: menulis ke folder pilihan (expo-file-system menolak membuat
// file baru di luar folder aplikasi), membaca MediaStore, memasang pembaruan, dan menutup
// layar di recent apps.
class ReeloffFilesModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private var installer: ApkInstaller? = null
  private var cover: RecentsCover? = null
  private val unduhan = ConcurrentHashMap<String, UnduhFile>()
  @Volatile private var lega = true

  private fun installer() = installer ?: ApkInstaller(context) { appContext.currentActivity }.also { installer = it }

  override fun definition() = ModuleDefinition {
    Name("ReeloffFiles")
    Events("onDownload")

    OnCreate {
      SumberSejajar.pasang(File(context.cacheDir, "indeks-video"))
      appContext.reactContext?.let { react ->
        cover = RecentsCover(react.applicationContext) { appContext.currentActivity }.also { it.register() }
      }
    }

    OnDestroy {
      Pemanas.ganti(emptyList(), 0)
      unduhan.values.forEach { it.close() }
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
      SumberSejajar.sambungan = jumlah.coerceIn(1, 24)
    }

    // Awal video berikutnya diambil ke cache pemutar. Daftar kosong = berhenti sekarang juga.
    Function("preload") { alamat: List<String>, isi: List<Double>, sambungan: Int ->
      Pemanas.ganti(alamat.zip(isi) { a, b -> Pemanas.Tugas(a, b.toLong()) }, sambungan)
    }

    // Wi-Fi berganti ke data seluler, atau internet baru kembali.
    Function("networkChanged") { UnduhSejajar.jaringanBerganti(SumberSejajar.klien) }

    AsyncFunction("clearIndexes") { SumberSejajar.gudang?.kosongkan() }

    // Lebar 1 cm di layar ini, dalam dp.
    Function("dpPerCm") {
      val m = context.resources.displayMetrics
      (m.xdpi / 2.54f / m.density).toDouble()
    }

    // False selama video yang ditonton masih mengejar cadangannya: unduhan mengalah.
    Function("setRoom") { cukup: Boolean -> lega = cukup }

    // Selesai = "done", dihentikan = "stopped"; yang sudah terunduh tetap ada di samping file tujuan.
    AsyncFunction("download") { id: String, alamat: String, path: String, sambungan: Int, promise: Promise ->
      val file = File(plainPath(path))
      val simpanan = Sediaan.cari(context, alamat)
      val u = UnduhFile(SumberSejajar.klien, alamat, file, sambungan.coerceIn(1, 24), simpanan) { lega }
      unduhan.put(id, u)?.close()
      Thread({
        try {
          val beres = u.jalankan { ada, total ->
            sendEvent("onDownload", mapOf("id" to id, "bytes" to ada.toDouble(), "total" to total.toDouble()))
          }
          unduhan.remove(id, u)
          promise.resolve(if (beres) "done" else "stopped")
        } catch (e: Exception) {
          unduhan.remove(id, u)
          promise.reject("DOWNLOAD", e.message ?: e.toString(), e)
        }
      }, "reeloff-unduh-utama").start()
    }

    Function("stopDownload") { id: String -> unduhan[id]?.close() }

    AsyncFunction("discardDownload") { path: String -> UnduhFile.hapus(File(plainPath(path))) }

    // Selama ada unduhan, layanan ini menjaga aplikasi tetap bekerja walau layarnya ditutup.
    Function("downloadNotice") { judul: String, isi: String, persen: Int ->
      LayananUnduh.tampilkan(context, judul, isi, persen)
    }
    Function("endDownloadNotice") { LayananUnduh.selesai(context) }

    // Gambar asli (sampai 16K ke atas) yang dibaca per bagian.
    View(GambarAsliView::class) {
      Events("onReady", "onProgress", "onBusy", "onFailed")
      Prop("uri") { view: GambarAsliView, uri: String? -> view.setAlamat(uri) }
      Prop("fit") { view: GambarAsliView, fit: String? -> view.setPenuh(fit == "cover") }
      OnViewDestroys { view: GambarAsliView -> view.lepas() }
    }

    // Layar penuh tanpa bilah status dan garis gestur.
    View(BilahTersembunyiView::class) {
      Name("BilahTersembunyi")
    }

    // Tombol Tempel di kunci koleksi. Isinya hanya diberikan ke kotak isian.
    AsyncFunction("readClipboard") {
      val papan = context.getSystemService(ClipboardManager::class.java)
      papan?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString() ?: ""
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
      val from = File(plainPath(fromUri))
      val to = File(toPath)
      val parent = to.parentFile
      if (parent != null && !parent.isDirectory && !parent.mkdirs()) {
        throw IOException("Folder tidak bisa dibuat: ${parent.path}")
      }
      // Di folder yang sama cukup ganti nama, tanpa menyalin isinya.
      if (!from.renameTo(to)) {
        from.copyTo(to, overwrite = true)
        from.delete()
      }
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
