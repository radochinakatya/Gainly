package expo.modules.gainlysteps

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import kotlinx.coroutines.CompletableDeferred

/**
 * Шаги из Samsung Health через Health Connect.
 * Samsung Health сам пишет шаги в Health Connect, если пользователь включил синхронизацию
 * (Samsung Health → Настройки → Health Connect). Gainly запрашивает только чтение шагов.
 */
object SamsungHealthBridge {
  const val REQUEST = 7142
  private const val SAMSUNG_HEALTH = "com.sec.android.app.shealth"
  val permissions = setOf(HealthPermission.getReadPermission(StepsRecord::class))

  @Volatile
  var pending: CompletableDeferred<Boolean>? = null

  private fun installed(context: Context, pkg: String): Boolean =
    try {
      if (Build.VERSION.SDK_INT >= 33) {
        context.packageManager.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(pkg, 0)
      }
      true
    } catch (_: Exception) {
      false
    }

  /** no-health-connect | health-connect-update | not-installed | ready | granted | error */
  suspend fun status(context: Context): String {
    if (!installed(context, SAMSUNG_HEALTH)) return "not-installed"
    return when (HealthConnectClient.getSdkStatus(context)) {
      HealthConnectClient.SDK_UNAVAILABLE -> "no-health-connect"
      HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "health-connect-update"
      HealthConnectClient.SDK_AVAILABLE ->
        try {
          val granted = HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
          if (granted.containsAll(permissions)) "granted" else "ready"
        } catch (_: Exception) {
          "error"
        }
      else -> "error"
    }
  }

  fun permissionIntent(context: Context): Intent =
    PermissionController.createRequestPermissionResultContract().createIntent(context, permissions)

  fun grantedFrom(resultCode: Int, data: Intent?): Boolean =
    PermissionController.createRequestPermissionResultContract().parseResult(resultCode, data).containsAll(permissions)

  /** Сумма шагов за период. Health Connect сам убирает пересечения записей. */
  suspend fun steps(context: Context, startMs: Long, endMs: Long): Long {
    val client = HealthConnectClient.getOrCreate(context)
    val granted = client.permissionController.getGrantedPermissions()
    if (!granted.containsAll(permissions)) throw IllegalStateException("нет разрешения на шаги")
    val response = client.aggregate(
      AggregateRequest(
        metrics = setOf(StepsRecord.COUNT_TOTAL),
        timeRangeFilter = TimeRangeFilter.between(Instant.ofEpochMilli(startMs), Instant.ofEpochMilli(endMs)),
        dataOriginFilter = setOf(DataOrigin(SAMSUNG_HEALTH)),
      ),
    )
    return response[StepsRecord.COUNT_TOTAL] ?: 0L
  }
}
