import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ArrowRightIcon, LockSimpleIcon } from 'phosphor-react-native';
import { OnboardingTop } from '../../features/profile/components/OnboardingTop';
import { aboutValid, useOnboarding, validateAbout } from '../../features/profile/onboarding';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { Segmented } from '../../shared/ui/controls/controls';
import { NumberField, TextField } from '../../shared/ui/fields/TextField';
import { Page } from '../../shared/ui/Page/Page';
import { Text } from '../../shared/ui/Text';

/** 1.1 Онбординг: о себе. */
export default function OnboardingAbout() {
  const { draft, set } = useOnboarding();
  const [touched, setTouched] = useState(false);
  const all = validateAbout(draft);
  const errors = touched ? all : ({} as Partial<typeof all>);
  const next = () => {
    setTouched(true);
    if (aboutValid(draft)) router.push('/onboarding/activity');
  };

  return (
    <Page
      gap={space.lg}
      header={<OnboardingTop step={1} />}
      bottom={<Button label="Дальше" icon={ArrowRightIcon} size="lg" variant="primary" fullWidth onPress={next} />}
    >
      <View style={{ gap: space.xs }}>
        <Text variant="h1">Давай знакомиться</Text>
        <Text color="muted">По этим данным посчитаю норму калорий и БЖУ. Они хранятся только на телефоне.</Text>
      </View>

      <View style={{ gap: space.sm }}>
        <TextField label="Как к тебе обращаться" value={draft.name} onChangeText={(name) => set({ name })} big autoCapitalize="words" error={errors.name} textContentType="givenName" />

        <View style={{ gap: space.xs }}>
          <Text variant="bodySStrong">Пол</Text>
          <Segmented
            label="Пол"
            height={44}
            value={draft.sex}
            onChange={(sex) => set({ sex })}
            options={[
              { value: 'f', label: 'Женский' },
              { value: 'm', label: 'Мужской' },
            ]}
          />
        </View>

        <View style={styles.three}>
          <NumberField style={styles.cell} big label="Год рождения" value={draft.birthYear} onValue={(birthYear) => set({ birthYear: birthYear == null ? null : Math.round(birthYear) })} maxLength={4} />
          <NumberField style={styles.cell} big label="Рост, см" value={draft.heightCm} onValue={(heightCm) => set({ heightCm })} maxLength={5} />
          <NumberField style={styles.cell} big label="Вес, кг" value={draft.weightKg} onValue={(weightKg) => set({ weightKg })} maxLength={5} />
        </View>
        {[errors.birthYear, errors.heightCm, errors.weightKg].filter(Boolean).map((e) => (
          <Text key={e} variant="caption" color="danger">
            {e}
          </Text>
        ))}

        <View style={styles.privacy}>
          <LockSimpleIcon size={20} color={colors.ink} style={{ marginTop: 2 }} />
          <Text variant="bodyS" color="accentInk" style={{ flex: 1 }}>
            Без регистрации и облака. Резервную копию можно сделать в профиле.
          </Text>
        </View>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  three: { flexDirection: 'row', gap: space.xs },
  cell: { flex: 1, paddingHorizontal: space.sm },
  privacy: { backgroundColor: colors.accentSoft, borderRadius: radius.md, flexDirection: 'row', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.md },
});
