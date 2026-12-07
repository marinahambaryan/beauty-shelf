package expo.modules.subjectcutout

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Rect
import android.net.Uri
import android.util.Base64
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The phone's own subject cut-out (D89). ML Kit lifts the product off its background on the
 * device, then it's trimmed like the admin's cut-out: 2% clear at the sides and top, none below
 * so it stands on the glass, at most 900 px on its long edge, as a PNG.
 */
class SubjectCutoutModule : Module() {
  private val segmenter by lazy {
    SubjectSegmentation.getClient(SubjectSegmenterOptions.Builder().enableForegroundBitmap().build())
  }

  override fun definition() = ModuleDefinition {
    Name("SubjectCutout")

    Function("isAvailable") { true }

    AsyncFunction("cutOut") { uri: String, promise: Promise ->
      val context = appContext.reactContext
      val bitmap = try {
        context?.contentResolver?.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it) }
      } catch (e: Exception) {
        null
      }
      if (bitmap == null) {
        promise.resolve(mapOf("reason" to "failed"))
        return@AsyncFunction
      }
      if (max(bitmap.width, bitmap.height) < 200 || min(bitmap.width, bitmap.height) < 120) {
        promise.resolve(mapOf("reason" to "small"))
        return@AsyncFunction
      }
      segmenter.process(InputImage.fromBitmap(bitmap, 0))
        .addOnSuccessListener { result ->
          val fg = result.foregroundBitmap
          promise.resolve(if (fg == null) mapOf("reason" to "too_little") else trim(fg, bitmap.width, bitmap.height))
        }
        // Includes "model not downloaded yet": the app falls back to the server cut-out.
        .addOnFailureListener { e -> promise.resolve(mapOf("reason" to "failed", "detail" to (e.message ?: e.toString()))) }
    }
  }

  private fun trim(fg: Bitmap, w: Int, h: Int): Map<String, Any> {
    val pixels = IntArray(fg.width * fg.height)
    fg.getPixels(pixels, 0, fg.width, 0, 0, fg.width, fg.height)
    var left = fg.width
    var top = fg.height
    var right = -1
    var bottom = -1
    for (y in 0 until fg.height) {
      for (x in 0 until fg.width) {
        if ((pixels[y * fg.width + x] ushr 24) > 32) {
          if (x < left) left = x
          if (x > right) right = x
          if (y < top) top = y
          if (y > bottom) bottom = y
        }
      }
    }
    if (right < 0) return mapOf("reason" to "too_little")
    val bw = right - left + 1
    val bh = bottom - top + 1
    if (bw.toLong() * bh < w.toLong() * h * 0.05) return mapOf("reason" to "too_little")
    if (bw >= w * 0.98 && bh >= h * 0.98) return mapOf("reason" to "too_much")
    if (bw.toFloat() / bh > 2.4f) return mapOf("reason" to "wide")

    val pad = (max(bw, bh) * 0.02f).roundToInt()
    val fullW = bw + pad * 2
    val fullH = bh + pad
    val scale = min(1f, 900f / max(fullW, fullH))
    val outW = (fullW * scale).roundToInt()
    val outH = (fullH * scale).roundToInt()
    val out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
    val p = (pad * scale).roundToInt()
    Canvas(out).drawBitmap(
      fg,
      Rect(left, top, right + 1, bottom + 1),
      Rect(p, p, outW - p, outH),
      null,
    )
    val bytes = ByteArrayOutputStream().use { stream ->
      out.compress(Bitmap.CompressFormat.PNG, 100, stream)
      stream.toByteArray()
    }
    return mapOf("base64" to Base64.encodeToString(bytes, Base64.NO_WRAP), "width" to outW, "height" to outH)
  }
}
