import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BottomTabInset } from '@/constants/theme';
import { NEMO_HISTORY } from '@/features/finance/routes';

import { Nemo } from './nemo';
import { makeStyles } from '@/theme/theme';

const SIZE = 68;
const MARGIN = 12;

// Remembered for the session, so Nemo stays where the user left it.
const saved = { x: -1, y: -1 };

const openChats = () => router.push(NEMO_HISTORY);
const tick = () => Haptics.selectionAsync();
const land = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
const remember = (px: number, py: number) => {
  saved.x = px;
  saved.y = py;
};

/**
 * Nemo floating above the tabs. Drag it anywhere; on release it glides to the
 * nearest side. Tap to open your conversations. Starts bottom right, just above
 * the tab bar.
 */
export function FloatingNemo() {
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const minY = insets.top + MARGIN;
  const maxY = height - insets.bottom - BottomTabInset - SIZE - MARGIN - 8;
  const maxX = width - SIZE - MARGIN;

  const x = useSharedValue(saved.x >= 0 ? Math.min(saved.x, maxX) : maxX);
  const y = useSharedValue(saved.y >= 0 ? Math.min(saved.y, maxY) : maxY);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const lifted = useSharedValue(0);

  const pan = usePanGesture({
    minDistance: 6,
    onActivate: () => {
      'worklet';
      startX.set(x.get());
      startY.set(y.get());
      lifted.set(withSpring(1, { damping: 12 }));
      scheduleOnRN(tick);
    },
    onUpdate: (e) => {
      'worklet';
      x.set(Math.min(Math.max(startX.get() + e.translationX, MARGIN), maxX));
      y.set(Math.min(Math.max(startY.get() + e.translationY, minY), maxY));
    },
    onDeactivate: (e) => {
      'worklet';
      // Glide to the nearer side, carrying a little of the throw.
      const projected = x.get() + e.velocityX * 0.15;
      const toX = projected + SIZE / 2 < width / 2 ? MARGIN : maxX;
      const toY = Math.min(Math.max(y.get() + e.velocityY * 0.1, minY), maxY);
      x.set(withSpring(toX, { damping: 16, stiffness: 160 }));
      y.set(withSpring(toY, { damping: 16, stiffness: 160 }));
      lifted.set(withSpring(0, { damping: 12 }));
      scheduleOnRN(remember, toX, toY);
      scheduleOnRN(land);
    },
  });

  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      scheduleOnRN(land);
      scheduleOnRN(openChats);
    },
  });

  const gesture = useCompetingGestures(pan, tap);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { scale: 1 + lifted.get() * 0.12 },
      { rotate: `${lifted.get() * -8}deg` },
    ],
    shadowOpacity: 0.12 + lifted.get() * 0.18,
  }));

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[styles.bubble, style]}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Chat with Nemo"
          accessibilityHint="Opens your conversations. Drag to move.">
          <Nemo mood="idle" size={SIZE - 6} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bubble: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: c.paper(0.85),
    borderWidth: 1,
    borderColor: c.paper(0.95),
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0b1640',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
}));
