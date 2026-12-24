package expo.modules.reelofffiles

import android.content.ContentUris
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.MediaStore

// Video dan gambar dari MediaStore yang berada di folder pilihan (beserta subfolder).
object MediaQuery {
  @Suppress("DEPRECATION") // DATA tetap terisi dan satu-satunya cara yang sama di semua versi.
  private const val PATH = MediaStore.MediaColumns.DATA

  fun run(context: Context, folders: List<String>): List<Map<String, Any?>> {
    val roots = folders.map { it.trimEnd('/') }.filter { it.startsWith("/") }.distinct()
    if (roots.isEmpty()) return emptyList()
    // "/A/B/%" tidak cocok dengan "/A/BC/x". Karakter khusus LIKE di-escape.
    val where = roots.joinToString(" OR ") { "$PATH LIKE ? ESCAPE '\\'" }
    val args = roots.map { escapeLike(it) + "/%" }.toTypedArray()
    val out = ArrayList<Map<String, Any?>>()
    read(context, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, where, args, out)
    read(context, MediaStore.Images.Media.EXTERNAL_CONTENT_URI, false, where, args, out)
    return out
  }

  private fun escapeLike(text: String) =
    text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

  private fun read(
    context: Context,
    base: Uri,
    video: Boolean,
    where: String,
    args: Array<String>,
    out: MutableList<Map<String, Any?>>
  ) {
    val columns = mutableListOf(
      MediaStore.MediaColumns._ID,
      PATH,
      MediaStore.MediaColumns.DISPLAY_NAME,
      MediaStore.MediaColumns.SIZE,
      MediaStore.MediaColumns.WIDTH,
      MediaStore.MediaColumns.HEIGHT,
      MediaStore.MediaColumns.DATE_MODIFIED,
      MediaStore.MediaColumns.MIME_TYPE
    )
    if (video) columns.add(MediaStore.Video.VideoColumns.DURATION)
    // Gambar selalu punya kolom putaran; video baru sejak Android 11.
    val rotationColumn = when {
      !video -> MediaStore.Images.ImageColumns.ORIENTATION
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> MediaStore.MediaColumns.ORIENTATION
      else -> null
    }
    rotationColumn?.let { columns.add(it) }

    context.contentResolver.query(base, columns.toTypedArray(), where, args, null)?.use { c ->
      val id = c.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
      val data = c.getColumnIndexOrThrow(PATH)
      val name = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
      val size = c.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
      val width = c.getColumnIndexOrThrow(MediaStore.MediaColumns.WIDTH)
      val height = c.getColumnIndexOrThrow(MediaStore.MediaColumns.HEIGHT)
      val date = c.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)
      val mime = c.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
      val duration = if (video) c.getColumnIndexOrThrow(MediaStore.Video.VideoColumns.DURATION) else -1
      val rotation = rotationColumn?.let { c.getColumnIndex(it) } ?: -1

      while (c.moveToNext()) {
        val path = c.getString(data) ?: continue
        val key = c.getLong(id)
        val turn = if (rotation >= 0) c.getInt(rotation) else 0
        val turned = turn == 90 || turn == 270
        val w = c.getInt(width)
        val h = c.getInt(height)
        out.add(
          mapOf(
            "id" to key.toString(),
            "uri" to ContentUris.withAppendedId(base, key).toString(),
            "name" to (c.getString(name) ?: path.substringAfterLast('/')),
            "folder" to path.substringBeforeLast('/'),
            "size" to c.getLong(size).toDouble(),
            "width" to if (turned) h else w,
            "height" to if (turned) w else h,
            "duration" to if (duration >= 0) c.getLong(duration) / 1000.0 else null,
            "date" to c.getLong(date) * 1000.0,
            "mime" to (c.getString(mime) ?: if (video) "video/*" else "image/*")
          )
        )
      }
    }
  }
}
