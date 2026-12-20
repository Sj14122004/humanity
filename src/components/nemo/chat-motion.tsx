import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { makeStyles } from '@/theme/theme';

/** Soft bubbles drifting up behind the chat, like Nemo's underwater home. */
export function AmbientBubbles({ count = 12 }: { count?: number }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: count }, (_, i) => (
        <Bubble key={i} index={i} />
      ))}
    </View>
  );
}

function Bubble({ index }: { index: number }) {
  const styles = useStyles();
  // Deterministic spread so bubbles don't jump between renders.
  const left = ((index * 37) % 92) + 2;
  const size = 8 + ((index * 13) % 22);
  const duration = 9000 + ((index * 1700) % 7000);
  const delay = (index * 900) % 6000;
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false)));
    return () => cancelAnimation(t);
  }, [t, delay, duration]);
  const style = useAnimatedStyle(() => {
    const p = t.get();
    return {
      opacity: p < 0.1 ? p * 4 : p > 0.85 ? (1 - p) * 2.6 : 0.4,
      transform: [{ translateY: (1 - p) * 900 - 100 }, { translateX: Math.sin(p * Math.PI * 4 + index) * 12 }],
    };
  });
  return (
    <Animated.View
      style={[styles.bubble, { left: `${left}%`, width: size, height: size, borderRadius: size / 2 }, style]}
    />
  );
}

/** Makes its child hop whenever `trigger` changes (e.g. when Nemo replies). */
export function Hop({ trigger, children }: { trigger: number; children: ReactNode }) {
  const y = useSharedValue(0);
  const s = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (trigger === 0 || reduceMotion) return;
    y.set(withSequence(withTiming(-16, { duration: 160, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 7, stiffness: 180 })));
    s.set(withSequence(withTiming(1.08, { duration: 160 }), withSpring(1, { damping: 6 })));
  }, [trigger, reduceMotion, y, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }, { scale: s.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Gently bobs while `active`: used for the thinking bubble. */
export function Bob({ active, children }: { active: boolean; children: ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (active) {
      y.set(withRepeat(withSequence(withTiming(-3, { duration: 450 }), withTiming(0, { duration: 450 })), -1));
    } else {
      cancelAnimation(y);
      y.set(withTiming(0));
    }
  }, [active, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Round send button that squashes on press and pops in when there's text. */
export function SendButton({ enabled, onPress }: { enabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const scale = useSharedValue(enabled ? 1 : 0.85);
  const lift = useSharedValue(0);
  useEffect(() => {
    scale.set(withSpring(enabled ? 1 : 0.85, { damping: 9 }));
  }, [enabled, scale]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: 0.3 + 0.7 * Math.min(1, Math.max(0, (scale.get() - 0.85) / 0.15)),
  }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        lift.set(withSequence(withTiming(-14, { duration: 140 }), withTiming(14, { duration: 0 }), withSpring(0, { damping: 10 })));
        onPress();
      }}
      onPressIn={() => scale.set(withSpring(0.88))}
      onPressOut={() => scale.set(withSpring(enabled ? 1 : 0.85))}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel="Send"
      accessibilityState={{ disabled: !enabled }}>
      <Animated.View style={[styles.send, style]}>
        <Animated.Text style={[styles.sendText, arrow]}>↑</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  bubble: {
    position: 'absolute',
    top: 0,
    backgroundColor: c.paper(0.55),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: c.ink,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sendText: { color: c.onInk, fontSize: 22, fontWeight: '700' },
}));
