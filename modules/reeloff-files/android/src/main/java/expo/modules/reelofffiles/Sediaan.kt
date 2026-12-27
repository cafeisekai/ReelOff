package expo.modules.reelofffiles

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import expo.modules.video.VideoManager
import java.io.File

/** Bagian file yang sudah ada di HP karena pernah ditonton, supaya tidak diunduh dua kali. */
@OptIn(UnstableApi::class)
object Sediaan {
  fun cari(context: Context, alamat: String): List<UnduhFile.Sediaan> = try {
    GambarAsliView.simpanan(context).ada(alamat)?.let { listOf(UnduhFile.Sediaan(0, it.length(), it)) }
      // Kunci cache pemutar adalah alamatnya sendiri.
      ?: VideoManager.cache.instance.getCachedSpans(alamat).mapNotNull { s ->
        val f: File? = s.file
        if (s.isCached && f != null) UnduhFile.Sediaan(s.position, s.length, f) else null
      }
  } catch (_: Exception) {
    emptyList()
  }
}
