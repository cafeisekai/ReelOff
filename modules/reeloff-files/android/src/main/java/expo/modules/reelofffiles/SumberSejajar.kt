package expo.modules.reelofffiles

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import expo.modules.video.PabrikSumber
import java.io.File
import java.io.IOException

/**
 * Sumber video untuk ExoPlayer: Internet Archive lewat [UnduhSejajar], alamat lain dan semua kegagalan lewat
 * sumber biasa milik expo-video. Dipasang lewat kait [PabrikSumber] (patches/expo-video).
 */
@OptIn(UnstableApi::class)
class SumberSejajar(private val biasa: DataSource.Factory, private val khusus: Int = 0) : BaseDataSource(true) {
  private var sejajar: UnduhSejajar? = null
  private var berindeks: BacaIndeks? = null
  private var cadangan: DataSource? = null
  private var alamat: Uri? = null
  private var berjalan = false

  override fun open(spec: DataSpec): Long {
    alamat = spec.uri
    transferInitializing(spec)
    bukaIndeks(spec)?.let {
      berindeks = it
      berjalan = true
      transferStarted(spec)
      return it.sisa
    }
    bukaSejajar(spec)?.let {
      sejajar = it
      berjalan = true
      transferStarted(spec)
      return it.sisa
    }
    return biasa.createDataSource().also { cadangan = it }.open(spec)
  }

  private val jumlah get() = if (khusus > 0) khusus else sambungan

  private fun bisa(spec: DataSpec) =
    jumlah >= 2 && spec.httpMethod == DataSpec.HTTP_METHOD_GET && milikIa(spec.uri)

  /** Awal video yang indeksnya sudah tersimpan di HP. */
  private fun bukaIndeks(spec: DataSpec): BacaIndeks? {
    if (!bisa(spec)) return null
    val g = gudang ?: return null
    val alamat = spec.uri.toString()
    val ada = g.ada(alamat)?.takeIf { spec.position < it.akhir } ?: return null
    return try {
      BacaIndeks(klien, alamat, KEPALA, spec.position, spec.length, jumlah, SABAR, g, ada)
    } catch (_: IOException) {
      null
    }
  }

  private fun bukaSejajar(spec: DataSpec): UnduhSejajar? {
    val kecil = spec.length != C.LENGTH_UNSET.toLong() && spec.length < 512 * 1024
    if (kecil || !bisa(spec)) return null
    val u = UnduhSejajar(klien, spec.uri.toString(), KEPALA, spec.position, spec.length, jumlah, SABAR)
    try {
      if (u.buka()) return u
    } catch (_: IOException) {
      // cara biasa di bawah yang melaporkan galatnya dengan bentuk yang dikenal pemutar
    }
    u.close()
    return null
  }

  override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
    val n = berindeks?.baca(buffer, offset, length)
      ?: sejajar?.baca(buffer, offset, length)
      ?: return cadangan!!.read(buffer, offset, length)
    if (n < 0) return C.RESULT_END_OF_INPUT
    bytesTransferred(n)
    return n
  }

  // Alamat asal, bukan hasil pengalihan: server IA tempat file disimpan bisa berganti.
  override fun getUri(): Uri? = alamat

  override fun close() {
    alamat = null
    try {
      berindeks?.close()
      sejajar?.close()
      cadangan?.close()
    } finally {
      berindeks = null
      sejajar = null
      cadangan = null
      if (berjalan) {
        berjalan = false
        transferEnded()
      }
    }
  }

  companion object {
    private val KEPALA = mapOf("User-Agent" to "ReelOFF (Android)")
    private const val SABAR = 60_000L // internet putus lebih lama dari ini dilaporkan ke pemutar
    val klien by lazy { UnduhSejajar.klienSejajar() }

    /** Sambungan per video; 0 atau 1 = cara biasa. Diubah dari JS. */
    @Volatile var sambungan = 0

    fun milikIa(uri: Uri) =
      uri.scheme == "https" && (uri.host == "archive.org" || uri.host?.endsWith(".archive.org") == true)

    @Volatile var gudang: GudangIndeks? = null
      private set

    fun pasang(folderIndeks: File) {
      gudang = GudangIndeks(folderIndeks)
      PabrikSumber.bungkus = { biasa -> DataSource.Factory { SumberSejajar(biasa) } }
    }
  }
}
