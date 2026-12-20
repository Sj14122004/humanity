import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { makeStyles } from '@/theme/theme';

export type UndoItem = { id: number; message: string; undo: () => void };

/**
 * A short-lived bar: "Expense removed · Undo". Hides itself after a few
 * seconds; tapping Undo runs `undo` and hides it straight away.
 */
export function UndoToast({ item, onDone, bottom }: { item: UndoItem | null; onDone: () => void; bottom: number }) {
  const styles = useStyles();
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(onDone, 6000);
    return () => clearTimeout(t);
  }, [item, onDone]);
  if (!item) return null;
  return (
    <Animated.View
      key={item.id}
      entering={FadeInDown.springify().damping(18)}
      exiting={FadeOutDown.duration(180)}
      style={[styles.toast, { bottom }]}
      accessibilityLiveRegion="polite">
      <Text style={styles.message} numberOfLines={2}>
        {item.message}
      </Text>
      <Pressable
        onPress={() => {
          item.undo();
          onDone();
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Undo: ${item.message}`}>
        <Text style={styles.undo}>Undo</Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: c.ink,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: { flex: 1, color: c.onInk, fontSize: 14, fontWeight: '500' },
  undo: { color: c.onInk, fontSize: 15, fontWeight: '800', textDecorationLine: 'underline' },
}));
