import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { colors, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

type ToastState = {
  id: number;
  message: string;
  sub?: string;
  tone: 'ink' | 'success';
  action?: { label: string; run: () => void };
  show: (t: { message: string; sub?: string; tone?: 'ink' | 'success'; action?: { label: string; run: () => void }; ms?: number }) => void;
  hide: () => void;
};

let timer: ReturnType<typeof setTimeout> | undefined;

/** Короткое сообщение внизу: «Банан удалён из завтрака — Вернуть». */
export const useToast = create<ToastState>((set) => ({
  id: 0,
  message: '',
  tone: 'ink',
  show: ({ message, sub, tone = 'ink', action, ms = 5000 }) => {
    if (timer) clearTimeout(timer);
    set((s) => ({ id: s.id + 1, message, sub, tone, action }));
    timer = setTimeout(() => set({ message: '' }), ms);
  },
  hide: () => {
    if (timer) clearTimeout(timer);
    set({ message: '' });
  },
}));

export function ToastHost() {
  const { message, sub, tone, action, hide, id } = useToast();
  const { bottom } = useSafeAreaInsets();
  useEffect(() => () => hide(), [hide]);
  if (!message) return null;
  const success = tone === 'success';
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(bottom, space.sm) + space.sm }]} key={id}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: success ? colors.successSoft : colors.ink }]}>
        <View style={styles.text}>
          <Text variant="bodySStrong" style={{ fontSize: success ? 16 : 14, color: success ? colors.ink : colors.surface }}>
            {message}
          </Text>
          {sub ? (
            <Text variant="caption" color="activityInk">
              {sub}
            </Text>
          ) : null}
        </View>
        {action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              action.run();
              hide();
            }}
            style={[styles.action, { backgroundColor: success ? colors.ink : colors.accent }]}
          >
            <Text variant="bodySStrong" style={{ color: success ? colors.surface : colors.ink }}>
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md },
  toast: { borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 64, paddingVertical: space.sm, paddingLeft: space.md, paddingRight: space.xs },
  text: { flex: 1 },
  action: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: space.md },
});
