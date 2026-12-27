import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarbellIcon } from 'phosphor-react-native';
import { restLeft, useSession } from '../session';
import { mmss } from '../../../shared/lib/dates';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Text } from '../../../shared/ui/Text';

/** Полоска над вкладками: текущее упражнение и остаток отдыха. На экране тренировки скрыта. */
export function SessionBar() {
  const session = useSession((s) => s.session);
  const path = usePathname();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!session?.rest) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [session?.rest]);
  if (!session || path.includes('/workouts/active')) return null;
  const ex = session.exercises[session.exIdx];
  const left = restLeft(session.rest, now);
  const restText = session.rest ? (left > 0 ? `отдых ${mmss(left)}` : 'отдых закончился') : 'тренировка идёт';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.title}. ${ex?.name ?? 'упражнение'}, ${restText}`}
      onPress={() => router.push('/workouts/active')}
      style={styles.bar}
    >
      <View style={styles.icon}>
        <BarbellIcon size={18} color={colors.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodySStrong" numberOfLines={1} style={{ fontFamily: 'Manrope_700Bold' }}>
          {ex?.name ?? session.title}
        </Text>
        <Text variant="caption" color="trainingInk" numberOfLines={1}>
          {session.title}, {restText}
        </Text>
      </View>
      <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
        Вернуться
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.trainingSoft,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.sm,
    marginBottom: space.xs,
  },
  icon: { backgroundColor: colors.training, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
});
