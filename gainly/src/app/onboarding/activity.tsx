import { router } from 'expo-router';
import { View } from 'react-native';
import { ArrowRightIcon } from 'phosphor-react-native';
import { LifestyleFields } from '../../features/profile/components/LifestyleFields';
import { OnboardingTop } from '../../features/profile/components/OnboardingTop';
import { useOnboarding } from '../../features/profile/onboarding';
import { space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

/** 2. Онбординг: активность. Шаги, тренировки и привычный день: от них зависит расход калорий. */
export default function OnboardingActivity() {
  const { draft, setLifestyle } = useOnboarding();
  return (
    <Page
      gap={space.md + 4}
      header={<OnboardingTop step={2} />}
      bottom={<Button label="Дальше" icon={ArrowRightIcon} size="lg" fullWidth onPress={() => router.push('/onboarding/goal')} />}
    >
      <View style={{ gap: space.xs }}>
        <Text variant="h1">Твоя активность</Text>
        <Text color="muted">Чем точнее ответы, тем ближе к жизни получится норма калорий. Отвечай про обычные недели, не про рекордные.</Text>
      </View>
      <LifestyleFields value={draft.lifestyle} onChange={setLifestyle} />
    </Page>
  );
}
