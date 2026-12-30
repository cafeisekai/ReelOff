package expo.modules.reelofffiles

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import expo.modules.video.VideoManager

/**
 * Mengambil awal video berikutnya ke cache pemutar: seluruh indeksnya (bisa 6 MB untuk video panjang,
 * dan tanpa itu gambar pertama tidak bisa tampil) ditambah beberapa detik isi. Indeksnya juga disimpan di
 * [GudangIndeks]. Tugas dengan isi 0 hanya mengambil indeksnya.
 */
@OptIn(UnstableApi::class)
object Pemanas {
  data class Tugas(val alamat: String, val isi: Long)

  private class Kerja(val tugas: List<Tugas>, val sambungan: Int) {
    @Volatile var batal = false
    var utas: Thread? = null
  }

  private var kini: Kerja? = null

  /**
   * Mengganti daftar yang disiapkan. Menunggu sebentar sampai yang lama melepas kuncinya di cache:
   * pemutar yang dibuka selagi kunci dipegang tidak akan menyimpan isinya.
   */
  @Synchronized
  fun ganti(tugas: List<Tugas>, sambungan: Int) {
    if (kini?.tugas == tugas && kini?.utas?.isAlive == true) return
    kini?.let {
      it.batal = true
      it.utas?.interrupt() // membangunkan pembaca yang menunggu isi
      it.utas?.join(TUNGGU)
    }
    kini = null
    if (tugas.isEmpty()) return
    val baru = Kerja(tugas, sambungan)
    baru.utas = Thread({ jalankan(baru) }, "reeloff-pemanas").apply { isDaemon = true; start() }
    kini = baru
  }

  private fun jalankan(k: Kerja) {
    for (t in k.tugas) {
      if (k.batal) return
      try {
        siapkan(k, t)
      } catch (_: Exception) {
        // hanya persiapan: pemutar mengambil sendiri nanti
      }
    }
  }

  private fun siapkan(k: Kerja, t: Tugas) {
    val uri = Uri.parse(t.alamat)
    if (!SumberSejajar.milikIa(uri)) return
    val gudang = SumberSejajar.gudang
    val simpan = gudang != null && gudang.ada(t.alamat) == null
    if (t.isi == 0L && !simpan) return
    var penulis: GudangIndeks.Penulis? = null
    val biasa = DefaultHttpDataSource.Factory()
    val sumber = CacheDataSource.Factory()
      .setCache(VideoManager.cache.instance)
      .setUpstreamDataSourceFactory(DataSource.Factory { SumberSejajar(biasa, k.sambungan) })
      .createDataSource()
    try {
      val total = sumber.open(DataSpec(uri))
      val penampung = ByteArray(64 * 1024)
      var ada = 0
      while (!k.batal && ada < KEPALA) { // cukup untuk membaca letak indeks
        val n = sumber.read(penampung, ada, KEPALA - ada)
        if (n == C.RESULT_END_OF_INPUT) return
        ada += n
      }
      val akhir = IndeksVideo.akhir(penampung, ada)
      if (simpan && akhir in 1 until total) penulis = gudang!!.Penulis(t.alamat, total, akhir).apply { tulis(penampung, ada) }
      val sasaran = akhir + t.isi
      var dibaca = ada.toLong()
      while (!k.batal && dibaca < sasaran) {
        val n = sumber.read(penampung, 0, penampung.size)
        if (n == C.RESULT_END_OF_INPUT) return
        penulis?.tulis(penampung, n)
        dibaca += n
      }
    } finally {
      Thread.interrupted() // penutupan menulis sisa ke cache dan tidak boleh terpotong
      try {
        penulis?.close()
      } finally {
        sumber.close()
      }
    }
  }

  private const val TUNGGU = 400L
  private const val KEPALA = 4096
}
