import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { getMeta, setMeta } from '../../shared/db/meta';
import { getStepsSource } from './steps';

const ASKED = 'stepsAsked';

/** Открывает экран «Шаги», где выбирается источник и просится доступ. */
export const openStepsScreen = () => router.push('/settings/steps');

/** Один раз после установки предлагает подключить шаги (Samsung Health или шагомер телефона). */
export async function askAboutStepsOnce() {
  if (Platform.OS !== 'android') return;
  if (await getMeta<boolean>(ASKED, false)) return;
  if ((await getStepsSource()) !== 'manual') return;
  await setMeta(ASKED, true);
  Alert.alert('Шаги', 'Подключи Samsung Health или шагомер телефона, и шаги будут подтягиваться сами. Для Samsung Health откроется запрос только на шаги.', [
    { text: 'Позже', style: 'cancel' },
    { text: 'Подключить', onPress: openStepsScreen },
  ]);
}
