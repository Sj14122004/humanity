import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COINS_LANDED_AT,
  CoinClusterScene,
  type ClusterArea,
} from '@/components/onboarding/coin-cluster-scene';
import { makeStyles } from '@/theme/theme';

const BUTTONS_DELAY = Math.round((COINS_LANDED_AT - 0.5) * 1000);

export default function OnboardingScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState<ClusterArea | null>(null);

  const onArtLayout = (e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setArea({ x, y, width, height });
  };


  return (
    <View style={styles.root}>
      <CoinClusterScene area={area} />

      <View style={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <Animated.View entering={FadeIn.delay(100).duration(600)} style={styles.brand}>
          <LinearGradient
            colors={['#4ce3ff', '#3a6bff', '#5a3dff']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logo}>
            <Text style={styles.logoLetter}>N</Text>
          </LinearGradient>
          <Text style={styles.brandName}>Nemo</Text>
        </Animated.View>

        <Animated.Text entering={FadeInDown.delay(250).duration(700)} style={styles.title}>
          Meet Nemo.{'\n'}The AI That Moves{'\n'}Your Money Forward.
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(450).duration(700)} style={styles.subtitle}>
          Smart budgeting, investing, and{'\n'}savings on autopilot.
        </Animated.Text>

        {/* The 3D coin cluster is drawn behind this empty area */}
        <View style={styles.art} onLayout={onArtLayout} pointerEvents="none" />

        <Animated.View entering={FadeInDown.delay(BUTTONS_DELAY).duration(700)} style={styles.actions}>
          <Pressable
            onPress={() => router.push('/sign-up')}
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
            accessibilityRole="button">
            <Text style={styles.primaryText}>Get Started</Text>
          </Pressable>
        </Animated.View>

        <Animated.View entering={FadeIn.delay(BUTTONS_DELAY + 250).duration(600)}>
          <Text style={styles.signIn}>
            Already have an account?{' '}
            <Text style={styles.signInLink} onPress={() => router.push('/sign-in')}>
              Sign In
            </Text>
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: {
    flex: 1,
    backgroundColor: c.bg,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: {
    color: c.onInk,
    fontSize: 22,
    fontWeight: '800',
  },
  brandName: {
    color: c.onInk,
    fontSize: 26,
    fontWeight: '700',
  },
  title: {
    marginTop: 32,
    color: c.onInk,
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 14,
    color: '#a9bce8',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  art: {
    flex: 1,
    alignSelf: 'stretch',
    marginVertical: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 14,
  },
  primary: {
    flex: 1,
    height: 58,
    borderRadius: 29,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: c.text,
    fontSize: 17,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  signIn: {
    marginTop: 18,
    color: '#a9bce8',
    fontSize: 14,
  },
  signInLink: {
    color: c.text,
    fontWeight: '700',
  },
}));
