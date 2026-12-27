import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { getMeta, META, setMeta } from '../../shared/db/meta';
import { getStore } from '../../shared/db/store';
import { colors, radius, space } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/Button';
import { MarkdownLite } from '../../shared/ui/MarkdownLite/MarkdownLite';
import { Text } from '../../shared/ui/Text';
import { CHANGELOG, changelogUntil, shouldShowChangelog, withoutDocTitle } from './docs';
import { currentAppVersion } from './install';

/** После обновления один раз показывает список изменений. На первой установке молчит. */
export function LaunchNotes() {
  const [open, setOpen] = useState(false);
  const version = currentAppVersion();
  useEffect(() => {
    void (async () => {
      const lastSeen = await getMeta(META.lastSeenVersion, '');
      const store = await getStore();
      const hasUserData = (await store.count('foodEntries')) + (await store.count('workouts')) + (await store.count('measurements')) > 0 || !!(await getMeta(META.profile, null));
      if (shouldShowChangelog({ current: version, lastSeen, hasUserData })) setOpen(true);
      else if (!lastSeen) await setMeta(META.lastSeenVersion, version);
    })();
  }, [version]);

  const close = async () => {
    await setMeta(META.lastSeenVersion, version);
    setOpen(false);
  };

  return (
    <Modal visible={open} animationType="fade" transparent onRequestClose={() => void close()}>
      <View style={styles.back}>
        <View style={styles.card}>
          <Text variant="h2">Что нового</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            <MarkdownLite text={withoutDocTitle(changelogUntil(CHANGELOG, version) || CHANGELOG)} />
          </ScrollView>
          <Button label="Понятно" size="lg" fullWidth onPress={() => void close()} />
          <Pressable accessibilityRole="button" onPress={() => { void close(); router.push('/settings/changelog'); }}>
            <Text variant="bodySStrong" color="muted" style={{ textAlign: 'center' }}>
              Весь список
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { backgroundColor: colors.overlay, flex: 1, justifyContent: 'center', padding: space.md },
  card: { backgroundColor: colors.bg, borderRadius: radius.xl, gap: space.sm, padding: space.md },
});
