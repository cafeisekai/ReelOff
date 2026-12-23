package expo.modules.reelofffiles

import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException

// Menulis ke folder pilihan pengguna di penyimpanan bersama. expo-file-system menolak
// membuat file baru di luar folder aplikasi, walau "Akses semua file" sudah aktif.
class ReeloffFilesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ReeloffFiles")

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
  }
}
