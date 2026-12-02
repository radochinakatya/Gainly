package expo.modules.gainlysteps

import android.app.Activity
import android.content.Context

/**
 * Заглушка: в сборку не положен Samsung Health Data SDK
 * (modules/gainly-steps/android/libs/samsung-health-data-api.aar), поэтому Samsung Health недоступен.
 */
object SamsungHealthBridge {
  suspend fun status(context: Context): String = "no-sdk"

  suspend fun requestPermission(context: Context, activity: Activity): Boolean = false

  suspend fun steps(context: Context, startMs: Long, endMs: Long): Long = 0L
}
