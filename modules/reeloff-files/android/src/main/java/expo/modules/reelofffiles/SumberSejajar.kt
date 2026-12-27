package expo.modules.reelofffiles

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import expo.modules.video.PabrikSumber
import java.io.IOException

/**
 * Sumber video untuk ExoPlayer: Internet Archive lewat [UnduhSejajar], alamat lain dan semua kegagalan lewat
 * sumber biasa milik expo-video. Dipasang lewat kait [PabrikSumber] (patches/expo-video).
 */
@OptIn(UnstableApi::class)
class SumberSejajar(private val biasa: DataSource.Factory, private val khusus: Int = 0) : BaseDataSource(true) {
  private var sejajar: UnduhSejajar? = null
  private var cadangan: DataSource? = null
  private var alamat: Uri? = null
  private var berjalan = false

  override fun open(spec: DataSpec): Long {
    alamat = spec.uri
    transferInitializing(spec)
    bukaSejajar(spec)?.let {
      sejajar = it
      berjalan = true
      transferStarted(spec)
      return it.sisa
    }
    return biasa.createDataSource().also { cadangan = it }.open(spec)
  }

  private fun bukaSejajar(spec: DataSpec): UnduhSejajar? {
    val jumlah = if (khusus > 0) khusus else sambungan
    val kecil = spec.length != C.LENGTH_UNSET.toLong() && spec.length < 512 * 1024
    if (jumlah < 2 || kecil || spec.httpMethod != DataSpec.HTTP_METHOD_GET || !milikIa(spec.uri)) return null
    val u = UnduhSejajar(klien, spec.uri.toString(), mapOf("User-Agent" to AGEN), spec.position, spec.length, jumlah)
    try {
      if (u.buka()) return u
    } catch (_: IOException) {
      // cara biasa di bawah yang melaporkan galatnya dengan bentuk yang dikenal pemutar
    }
    u.close()
    return null
  }

  override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
    val u = sejajar ?: return cadangan!!.read(buffer, offset, length)
    val n = u.baca(buffer, offset, length)
    if (n < 0) return C.RESULT_END_OF_INPUT
    bytesTransferred(n)
    return n
  }

  // Alamat asal, bukan hasil pengalihan: server IA tempat file disimpan bisa berganti.
  override fun getUri(): Uri? = alamat

  override fun close() {
    alamat = null
    try {
      sejajar?.close()
      cadangan?.close()
    } finally {
      sejajar = null
      cadangan = null
      if (berjalan) {
        berjalan = false
        transferEnded()
      }
    }
  }

  companion object {
    private const val AGEN = "ReelOFF (Android)"
    val klien by lazy { UnduhSejajar.klienSejajar() }

    /** Sambungan per video; 0 atau 1 = cara biasa. Diubah dari JS. */
    @Volatile var sambungan = 0

    fun milikIa(uri: Uri) =
      uri.scheme == "https" && (uri.host == "archive.org" || uri.host?.endsWith(".archive.org") == true)

    fun pasang() {
      PabrikSumber.bungkus = { biasa -> DataSource.Factory { SumberSejajar(biasa) } }
    }
  }
}
