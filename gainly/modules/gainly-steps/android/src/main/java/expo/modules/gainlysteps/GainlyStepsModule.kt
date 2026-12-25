package expo.modules.gainlysteps

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Шаги.
 *  - Samsung Health: шаги, которые Samsung Health пишет в Health Connect (см. SamsungHealthBridge).
 *  - Шагомер телефона: системный датчик TYPE_STEP_COUNTER (счётчик с момента перезагрузки).
 */
class GainlyStepsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("E_NO_CONTEXT", "Контекст приложения недоступен", null)

  override fun definition() = ModuleDefinition {
    Name("GainlySteps")

    // ----- Samsung Health через Health Connect -----

    /** not-installed | no-health-connect | health-connect-update | ready | granted | error */
    AsyncFunction("samsungStatus") Coroutine { ->
      SamsungHealthBridge.status(context)
    }

    /** Показывает окно Health Connect. Возвращает true, если разрешено читать только шаги. */
    AsyncFunction("samsungRequestPermission") Coroutine { ->
      val activity = appContext.currentActivity ?: throw CodedException("E_NO_ACTIVITY", "Нет активного экрана для окна разрешения", null)
      if (SamsungHealthBridge.status(context) == "granted") {
        true
      } else {
        val wait = CompletableDeferred<Boolean>()
        SamsungHealthBridge.pending = wait
        withContext(Dispatchers.Main) {
          @Suppress("DEPRECATION")
          activity.startActivityForResult(SamsungHealthBridge.permissionIntent(context), SamsungHealthBridge.REQUEST)
        }
        try {
          wait.await()
        } finally {
          if (SamsungHealthBridge.pending === wait) SamsungHealthBridge.pending = null
        }
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == SamsungHealthBridge.REQUEST) {
        SamsungHealthBridge.pending?.complete(SamsungHealthBridge.grantedFrom(payload.resultCode, payload.data))
      }
    }

    /** Сумма шагов за период (миллисекунды, локальное время устройства). */
    AsyncFunction("samsungSteps") Coroutine { startMs: Double, endMs: Double ->
      SamsungHealthBridge.steps(context, startMs.toLong(), endMs.toLong()).toDouble()
    }

    // ----- Шагомер телефона -----

    AsyncFunction("sensorAvailable") { ->
      val sm = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
      sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
    }

    AsyncFunction("sensorPermissionGranted") { ->
      Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
    }

    /**
     * Один отсчёт счётчика шагов: { value: шагов с момента перезагрузки, boot: номер загрузки системы }.
     * По номеру загрузки видно, что телефон перезагружался и счётчик обнулился.
     */
    AsyncFunction("readStepCounter") { promise: Promise ->
      val ctx = context
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED
      ) {
        promise.reject("E_PERMISSION", "Нет разрешения на распознавание активности", null)
        return@AsyncFunction
      }
      val sm = ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager
      val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      if (sensor == null) {
        promise.reject("E_NO_SENSOR", "На телефоне нет датчика шагов", null)
        return@AsyncFunction
      }
      val handler = Handler(Looper.getMainLooper())
      var done = false
      val listener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
          if (done) return
          done = true
          sm.unregisterListener(this)
          val boot = try {
            Settings.Global.getInt(ctx.contentResolver, Settings.Global.BOOT_COUNT)
          } catch (e: Exception) {
            -1
          }
          promise.resolve(mapOf("value" to event.values[0].toDouble(), "boot" to boot))
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
      }
      sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL)
      handler.postDelayed({
        if (!done) {
          done = true
          sm.unregisterListener(listener)
          promise.reject("E_TIMEOUT", "Датчик шагов не ответил", null)
        }
      }, 4000)
    }
  }
}
