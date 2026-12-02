package expo.modules.gainlysteps

import android.app.Activity
import android.content.Context
import com.samsung.android.sdk.health.data.HealthDataService
import com.samsung.android.sdk.health.data.HealthDataStore
import com.samsung.android.sdk.health.data.error.HealthDataException
import com.samsung.android.sdk.health.data.error.ResolvablePlatformException
import com.samsung.android.sdk.health.data.permission.AccessType
import com.samsung.android.sdk.health.data.permission.Permission
import com.samsung.android.sdk.health.data.request.DataType
import com.samsung.android.sdk.health.data.request.DataTypes
import com.samsung.android.sdk.health.data.request.LocalTimeFilter
import com.samsung.android.sdk.health.data.request.LocalTimeGroup
import com.samsung.android.sdk.health.data.request.LocalTimeGroupUnit
import com.samsung.android.sdk.health.data.request.Ordering
import java.time.Instant
import java.time.ZoneId

/**
 * Чтение шагов из Samsung Health через Samsung Health Data SDK (developer.samsung.com/health/data).
 * Нужны Samsung Health 6.30.2+, Android 10+. Для проверки в Samsung Health включается режим разработчика
 * (Настройки → О Samsung Health → нажать на версию 10 раз → «Режим разработчика (Samsung Health Data SDK)»),
 * для публикации приложения нужна заявка партнёра в Samsung.
 *
 * Имена и пакеты взяты из документации SDK; если Gradle ругается на импорт, сверь их с поставляемым AAR.
 */
object SamsungHealthBridge {
  private val permissions = setOf(Permission.of(DataTypes.STEPS, AccessType.READ))

  private fun store(context: Context): HealthDataStore = HealthDataService.getStore(context)

  /** Переводим ошибки SDK в короткие коды для приложения. */
  private fun codeOf(e: Exception): String {
    val platform = e as? ResolvablePlatformException
    return when (platform?.errorCode) {
      com.samsung.android.sdk.health.data.error.ErrorCode.ERR_PLATFORM_NOT_INSTALLED -> "not-installed"
      com.samsung.android.sdk.health.data.error.ErrorCode.ERR_OLD_VERSION_PLATFORM -> "old-version"
      com.samsung.android.sdk.health.data.error.ErrorCode.ERR_PLATFORM_DISABLED -> "disabled"
      else -> "error"
    }
  }

  suspend fun status(context: Context): String =
    try {
      if (store(context).getGrantedPermissions(permissions).containsAll(permissions)) "granted" else "ready"
    } catch (e: HealthDataException) {
      codeOf(e)
    } catch (e: Exception) {
      codeOf(e)
    }

  suspend fun requestPermission(context: Context, activity: Activity): Boolean =
    try {
      val s = store(context)
      if (s.getGrantedPermissions(permissions).containsAll(permissions)) {
        true
      } else {
        // здесь Samsung Health показывает своё окно «Разрешить Gainly читать шаги?»
        s.requestPermissions(permissions, activity).containsAll(permissions)
      }
    } catch (e: Exception) {
      false
    }

  /** Сумма шагов за период по данным Samsung Health (телефон и часы, как в трекере шагов). */
  suspend fun steps(context: Context, startMs: Long, endMs: Long): Long {
    val zone = ZoneId.systemDefault()
    val start = Instant.ofEpochMilli(startMs).atZone(zone).toLocalDateTime()
    val end = Instant.ofEpochMilli(endMs).atZone(zone).toLocalDateTime()
    val request = DataType.StepsType.TOTAL.requestBuilder
      .setLocalTimeFilterWithGroup(LocalTimeFilter.of(start, end), LocalTimeGroup.of(LocalTimeGroupUnit.HOURLY, 1))
      .setOrdering(Ordering.ASC)
      .build()
    return store(context).aggregateData(request).dataList.sumOf { (it.value as? Long) ?: 0L }
  }
}
