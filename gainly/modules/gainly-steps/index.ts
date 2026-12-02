import { requireOptionalNativeModule } from 'expo';

export type SamsungNativeStatus = 'no-sdk' | 'not-installed' | 'old-version' | 'disabled' | 'ready' | 'granted' | 'error';

export type StepsNative = {
  samsungStatus(): Promise<SamsungNativeStatus>;
  samsungRequestPermission(): Promise<boolean>;
  samsungSteps(startMs: number, endMs: number): Promise<number>;
  sensorAvailable(): Promise<boolean>;
  sensorPermissionGranted(): Promise<boolean>;
  readStepCounter(): Promise<{ value: number; boot: number }>;
};

/** Нативный модуль шагов. null, если приложение запущено без собственной сборки (Expo Go) или не на Android. */
export default requireOptionalNativeModule<StepsNative>('GainlySteps');
