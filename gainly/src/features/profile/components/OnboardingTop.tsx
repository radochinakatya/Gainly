import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ArrowLeftIcon } from 'phosphor-react-native';
import { space } from '../../../shared/theme/tokens';
import { SegmentBar } from '../../../shared/ui/Blocks/blocks';
import { RoundButton } from '../../../shared/ui/controls/controls';
import { Text } from '../../../shared/ui/Text';

export const ONBOARDING_STEPS = 4;

/** Верх онбординга: «назад» (со 2-го шага), сегменты и «N из 4». */
export function OnboardingTop({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <View style={styles.row}>
      {step > 1 ? <RoundButton icon={ArrowLeftIcon} label="Назад" size={40} iconSize={18} onPress={() => router.back()} /> : null}
      <SegmentBar total={ONBOARDING_STEPS} filled={step} label={`Шаг ${step} из ${ONBOARDING_STEPS}`} />
      <Text variant="captionStrong" color="muted" numberOfLines={1}>
        {step} из {ONBOARDING_STEPS}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40, marginBottom: space.xs } });
