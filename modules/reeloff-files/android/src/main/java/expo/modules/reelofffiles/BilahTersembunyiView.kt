package expo.modules.reelofffiles

import android.content.Context
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * BilahTersembunyi untuk React Native. Harus turunan ExpoView: R8 hanya membiarkan nama dan pembuat
 * turunan ExpoView, sedangkan Expo membuat tampilan lewat keduanya.
 */
class BilahTersembunyiView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  init {
    addView(BilahTersembunyi(context))
  }
}
