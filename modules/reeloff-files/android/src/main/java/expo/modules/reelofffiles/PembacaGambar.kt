package expo.modules.reelofffiles

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import java.io.BufferedInputStream
import java.io.IOException
import kotlin.math.max

/**
 * Satu file gambar yang dibaca per bagian, sehingga gambar 16K tidak perlu dimuat utuh. Semua
 * fungsi dipanggil dari satu utas yang sama. [mentah] = ukuran piksel di file; [lebar] dan
 * [tinggi] = ukuran setelah diputar sesuai EXIF, seperti yang dilihat pemakai.
 */
class PembacaGambar private constructor(
  private val pembaca: BitmapRegionDecoder,
  /** Dari koordinat file ke koordinat tampil. */
  val keTampil: Matrix,
  val lebar: Int,
  val tinggi: Int,
) {
  val lebarMentah = pembaca.width
  val tinggiMentah = pembaca.height

  /** Langsung ke memori grafis bila bisa: tidak ada salinan ganda dan layar tidak tersendat. */
  fun baca(kotak: Kotak, cuplikan: Int, grafis: Boolean): Bitmap {
    val opsi = BitmapFactory.Options().apply { inSampleSize = cuplikan }
    val r = Rect(kotak.kiri, kotak.atas, kotak.kanan, kotak.bawah)
    if (grafis && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      opsi.inPreferredConfig = Bitmap.Config.HARDWARE
      try {
        pembaca.decodeRegion(r, opsi)?.let { return it }
      } catch (_: IllegalArgumentException) {
        // ruang warna yang tidak didukung memori grafis
      }
      opsi.inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    return pembaca.decodeRegion(r, opsi) ?: throw IOException("Bagian gambar tidak terbaca")
  }

  fun tutup() = pembaca.recycle()

  class TerlaluBesar : IOException("Memori HP tidak cukup untuk gambar ini")

  companion object {
    fun buka(context: Context, uri: Uri): PembacaGambar {
      val cr = context.contentResolver
      val pembaca = (cr.openFileDescriptor(uri, "r") ?: throw IOException("File tidak ada")).use {
        @Suppress("DEPRECATION")
        BitmapRegionDecoder.newInstance(it.fileDescriptor, false)
      } ?: throw IOException("Jenis gambar tidak didukung")
      val w = pembaca.width
      val h = pembaca.height
      val perlu = cr.openInputStream(uri)?.use { HitungGambar.memoriKerja(BufferedInputStream(it), w, h) } ?: 0
      if (perlu > longgar(context)) {
        pembaca.recycle()
        throw TerlaluBesar()
      }
      val putar = try {
        cr.openInputStream(uri)?.use {
          ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }
      } catch (_: Exception) {
        null // tanpa EXIF
      } ?: ExifInterface.ORIENTATION_NORMAL
      val rebah = putar in ExifInterface.ORIENTATION_TRANSPOSE..ExifInterface.ORIENTATION_ROTATE_270
      return PembacaGambar(pembaca, matriks(putar, w, h), if (rebah) h else w, if (rebah) w else h)
    }

    /** Memori yang boleh dipakai untuk membaca, dengan sisa supaya aplikasi lain tidak ditutup sistem. */
    private fun longgar(context: Context): Long {
      val info = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(info)
      return max(0, info.availMem - info.threshold) * 6 / 10
    }

    /** Jatah satu bagian gambar: 1,2% RAM, antara 32 dan 96 MB. */
    fun jatah(context: Context): Long {
      val info = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(info)
      return (info.totalMem * 12 / 1000).coerceIn(32L shl 20, 96L shl 20)
    }

    fun matriks(putar: Int, w: Int, h: Int) = Matrix().apply {
      val lw = w.toFloat()
      val lh = h.toFloat()
      when (putar) {
        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> { setScale(-1f, 1f); postTranslate(lw, 0f) }
        ExifInterface.ORIENTATION_ROTATE_180 -> { setRotate(180f); postTranslate(lw, lh) }
        ExifInterface.ORIENTATION_FLIP_VERTICAL -> { setScale(1f, -1f); postTranslate(0f, lh) }
        ExifInterface.ORIENTATION_TRANSPOSE -> { setRotate(90f); postScale(-1f, 1f) }
        ExifInterface.ORIENTATION_ROTATE_90 -> { setRotate(90f); postTranslate(lh, 0f) }
        ExifInterface.ORIENTATION_TRANSVERSE -> { setRotate(-90f); postScale(-1f, 1f); postTranslate(lh, lw) }
        ExifInterface.ORIENTATION_ROTATE_270 -> { setRotate(-90f); postTranslate(0f, lw) }
      }
    }
  }
}
