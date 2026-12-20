import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { PrimaryButton } from '@/components/auth/auth-ui';

import { Nemo, type NemoMood } from './nemo';
import { makeStyles } from '@/theme/theme';

/** Reveals text a few characters at a time, like Nemo is saying it. */
export function useTypewriter(text: string, speed = 18) {
  const reduceMotion = useReducedMotion();
  const [count, setCount] = useState(reduceMotion ? text.length : 0);
  const [prev, setPrev] = useState(text);
  if (prev !== text) {
    setPrev(text);
    setCount(reduceMotion ? text.length : 0);
  }
  useEffect(() => {
    if (count >= text.length) return;
    const id = setTimeout(() => setCount((c) => Math.min(text.length, c + 2)), speed);
    return () => clearTimeout(id);
  }, [count, text, speed]);
  return { shown: text.slice(0, count), done: count >= text.length };
}

/** A speech bubble pointing at Nemo, with optional typewriter text. */
export function SpeechBubble({
  text,
  animate = true,
  tail = 'left',
}: {
  text: string;
  animate?: boolean;
  tail?: 'left' | 'top';
}) {
  const styles = useStyles();
  const { shown } = useTypewriter(text);
  return (
    <Animated.View entering={ZoomIn.duration(260)} style={[styles.bubble, tail === 'top' && styles.bubbleTop]}>
      <View style={[styles.tail, tail === 'top' ? styles.tailTop : styles.tailLeft]} />
      <Text style={styles.bubbleText} accessibilityLabel={text}>
        {animate ? shown : text}
      </Text>
    </Animated.View>
  );
}

/** Three bouncing dots, shown while Nemo works something out. */
export function ThinkingDots() {
  const styles = useStyles();
  return (
    <View style={styles.dots} accessibilityLabel="Nemo is thinking">
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} />
      ))}
    </View>
  );
}

function Dot({ index }: { index: number }) {
  const styles = useStyles();
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(
      withDelay(
        index * 140,
        withRepeat(withSequence(withTiming(-5, { duration: 260 }), withTiming(0, { duration: 260 })), -1),
      ),
    );
  }, [index, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }], opacity: 0.5 + -y.get() / 10 }));
  return <Animated.View style={[styles.dot, style]} />;
}

// ---- Confetti --------------------------------------------------------------

const CONFETTI_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#ffe3a3'];

function Piece({ index, count }: { index: number; count: number }) {
  const styles = useStyles();
  const t = useSharedValue(0);
  const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.3;
  const distance = 90 + (index % 5) * 28;
  useEffect(() => {
    t.set(withDelay((index % 6) * 30, withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) })));
  }, [index, t]);
  const style = useAnimatedStyle(() => {
    const p = t.get();
    return {
      opacity: p < 0.8 ? 1 : (1 - p) * 5,
      transform: [
        { translateX: Math.cos(angle) * distance * p },
        { translateY: Math.sin(angle) * distance * p + 120 * p * p },
        { rotate: `${p * 540 * (index % 2 ? 1 : -1)}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        { backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length], borderRadius: index % 3 === 0 ? 5 : 2 },
        style,
      ]}
    />
  );
}

/** A one-off burst of confetti from the centre of its container. */
export function Confetti({ count = 28 }: { count?: number }) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={styles.confetti}>
      {Array.from({ length: count }, (_, i) => (
        <Piece key={i} index={i} count={count} />
      ))}
    </View>
  );
}

// ---- Overlays ----------------------------------------------------------------

/** Full-screen moment with Nemo: used for goal celebrations and the welcome. */
export function NemoMoment({
  visible,
  mood,
  title,
  message,
  bullets,
  button,
  onClose,
  confetti,
}: {
  visible: boolean;
  mood: NemoMood;
  title: string;
  message: string;
  bullets?: string[];
  button: string;
  onClose: () => void;
  confetti?: boolean;
}) {
  const styles = useStyles();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View entering={ZoomIn.springify().damping(14)} exiting={FadeOut} style={styles.card}>
          <View style={styles.nemoWrap}>
            {confetti && <Confetti />}
            <Nemo mood={mood} size={150} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <SpeechBubble text={message} tail="top" />
          {bullets && (
            <Animated.View entering={FadeIn.delay(600)} style={styles.bullets}>
              {bullets.map((b) => (
                <Text key={b} style={styles.bullet}>
                  {b}
                </Text>
              ))}
            </Animated.View>
          )}
          <PrimaryButton label={button} onPress={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Nemo with a short message, as a tappable card row. */
export function NemoNote({
  mood,
  text,
  onPress,
  size = 64,
}: {
  mood: NemoMood;
  text: string;
  onPress?: () => void;
  size?: number;
}) {
  const styles = useStyles();
  const body = (
    <View style={styles.note}>
      <Nemo mood={mood} size={size} />
      <View style={styles.flex}>
        <SpeechBubble text={text} />
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="Opens a chat with Nemo">
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  bubble: {
    backgroundColor: c.surface,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  bubbleTop: { alignSelf: 'stretch' },
  tail: { position: 'absolute', width: 14, height: 14, backgroundColor: c.surface, transform: [{ rotate: '45deg' }] },
  tailLeft: { left: -5, top: 16 },
  tailTop: { top: -5, alignSelf: 'center' },
  bubbleText: { color: c.text, fontSize: 15, lineHeight: 21 },
  dots: { flexDirection: 'row', gap: 5, paddingVertical: 6, paddingHorizontal: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent },
  confetti: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  piece: { position: 'absolute', width: 9, height: 13 },
  backdrop: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: c.bg,
    borderRadius: 32,
    padding: 22,
    gap: 16,
    alignItems: 'center',
  },
  nemoWrap: { alignItems: 'center', justifyContent: 'center', marginTop: -70 },
  title: { color: c.text, fontSize: 24, fontWeight: '700', textAlign: 'center', letterSpacing: -0.4 },
  bullets: { alignSelf: 'stretch', gap: 8 },
  bullet: { color: c.text, fontSize: 15, lineHeight: 21 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10 },
}));
