import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

/**
 * Nemo: an original character, a glossy blue orb with a sparkle on top.
 * Everything is drawn with vector shapes and animated: it floats, breathes,
 * blinks, glances around, and its face, arms and body react to its mood.
 */

export type NemoMood =
  | 'idle'
  | 'happy'
  | 'excited'
  | 'thinking'
  | 'concerned'
  | 'talking'
  | 'listening'
  | 'waving';

type Face = {
  smile: number; // -1 frown … 1 big smile
  open: number; // 0 closed … 1 open mouth
  happyEyes: number; // 0 open eyes … 1 "^ ^" eyes
  sad: number; // brow worry
  raise: number; // one brow raised (curious)
  tilt: number; // head tilt in degrees
  cheeks: number; // blush
  lookX: number; // pupils, -1 … 1
  lookY: number;
};

const FACES: Record<NemoMood, Face> = {
  idle: { smile: 0.5, open: 0, happyEyes: 0, sad: 0, raise: 0, tilt: 0, cheeks: 0.3, lookX: 0, lookY: 0 },
  happy: { smile: 1, open: 0.2, happyEyes: 0, sad: 0, raise: 0, tilt: -4, cheeks: 0.8, lookX: 0, lookY: 0 },
  excited: { smile: 1, open: 0.75, happyEyes: 1, sad: 0, raise: 0, tilt: 0, cheeks: 1, lookX: 0, lookY: 0 },
  thinking: { smile: 0.1, open: 0, happyEyes: 0, sad: 0, raise: 1, tilt: -8, cheeks: 0.2, lookX: 0.7, lookY: -0.8 },
  concerned: { smile: -0.6, open: 0, happyEyes: 0, sad: 1, raise: 0, tilt: 4, cheeks: 0, lookX: 0, lookY: 0.5 },
  talking: { smile: 0.6, open: 0.1, happyEyes: 0, sad: 0, raise: 0, tilt: 0, cheeks: 0.4, lookX: 0, lookY: 0 },
  listening: { smile: 0.5, open: 0, happyEyes: 0, sad: 0, raise: 0.4, tilt: 6, cheeks: 0.3, lookX: 0, lookY: 0.7 },
  waving: { smile: 1, open: 0.35, happyEyes: 0, sad: 0, raise: 0, tilt: -3, cheeks: 0.7, lookX: 0, lookY: 0 },
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const INK = '#0b1640';
const ARM = '#3a64f0';

// Arm from a shoulder at an angle (degrees, 0 = right, 90 = down).
function armPath(sx: number, sy: number, angle: number) {
  'worklet';
  const r = (angle * Math.PI) / 180;
  return `M${sx},${sy} L${sx + Math.cos(r) * 15},${sy + Math.sin(r) * 15}`;
}

function starPath(cx: number, cy: number, r: number) {
  'worklet';
  const k = r * 0.22;
  return `M${cx},${cy - r} Q${cx + k},${cy - k} ${cx + r},${cy} Q${cx + k},${cy + k} ${cx},${cy + r} Q${cx - k},${cy + k} ${cx - r},${cy} Q${cx - k},${cy - k} ${cx},${cy - r}Z`;
}

const spring = { damping: 14, stiffness: 140 };

export function Nemo({ mood = 'idle', size = 120 }: { mood?: NemoMood; size?: number }) {
  const reduceMotion = useReducedMotion();
  const face = FACES[mood];

  // Always-on life: floating, breathing, blinking, glancing, sparkle twinkle.
  const float = useSharedValue(0);
  const blink = useSharedValue(1);
  const glance = useSharedValue(0);
  const twinkle = useSharedValue(0);
  const orbit = useSharedValue(0);

  // Mood-driven.
  const smile = useSharedValue(face.smile);
  const open = useSharedValue(face.open);
  const talk = useSharedValue(0);
  const happyEyes = useSharedValue(face.happyEyes);
  const sad = useSharedValue(face.sad);
  const raise = useSharedValue(face.raise);
  const tilt = useSharedValue(face.tilt);
  const cheeks = useSharedValue(face.cheeks);
  const lookX = useSharedValue(face.lookX);
  const lookY = useSharedValue(face.lookY);
  const bounce = useSharedValue(0);
  const wave = useSharedValue(0);
  const armsUp = useSharedValue(0);
  const thinking = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    const ease = Easing.inOut(Easing.sin);
    float.set(withRepeat(withTiming(1, { duration: 2600, easing: ease }), -1, true));
    blink.set(
      withRepeat(
        withSequence(
          withDelay(2600, withTiming(0.08, { duration: 70 })),
          withTiming(1, { duration: 110 }),
          withDelay(180, withTiming(0.08, { duration: 70 })),
          withTiming(1, { duration: 110 }),
          withDelay(3400, withTiming(1, { duration: 1 })),
        ),
        -1,
      ),
    );
    glance.set(
      withRepeat(
        withSequence(
          withDelay(1800, withTiming(0.6, { duration: 260 })),
          withDelay(1300, withTiming(-0.5, { duration: 320 })),
          withDelay(1500, withTiming(0, { duration: 260 })),
        ),
        -1,
      ),
    );
    twinkle.set(withRepeat(withTiming(1, { duration: 1800, easing: ease }), -1, true));
    orbit.set(withRepeat(withTiming(360, { duration: 2200, easing: Easing.linear }), -1));
    return () => {
      [float, blink, glance, twinkle, orbit].forEach((v) => cancelAnimation(v));
    };
  }, [reduceMotion, float, blink, glance, twinkle, orbit]);

  useEffect(() => {
    const f = FACES[mood];
    smile.set(withSpring(f.smile, spring));
    open.set(withSpring(f.open, spring));
    happyEyes.set(withTiming(f.happyEyes, { duration: 220 }));
    sad.set(withSpring(f.sad, spring));
    raise.set(withSpring(f.raise, spring));
    tilt.set(withSpring(f.tilt, spring));
    cheeks.set(withTiming(f.cheeks, { duration: 300 }));
    lookX.set(withSpring(f.lookX, spring));
    lookY.set(withSpring(f.lookY, spring));
    thinking.set(withTiming(mood === 'thinking' ? 1 : 0, { duration: 250 }));
    armsUp.set(withSpring(mood === 'excited' ? 1 : 0, spring));

    if (reduceMotion) return;
    talk.set(
      mood === 'talking'
        ? withRepeat(withSequence(withTiming(1, { duration: 120 }), withTiming(0.15, { duration: 150 })), -1, true)
        : withTiming(0, { duration: 120 }),
    );
    wave.set(
      mood === 'waving'
        ? withRepeat(withSequence(withTiming(1, { duration: 220 }), withTiming(0, { duration: 220 })), -1, true)
        : withTiming(0, { duration: 200 }),
    );
    bounce.set(
      mood === 'excited'
        ? withRepeat(
            withSequence(
              withTiming(-12, { duration: 200, easing: Easing.out(Easing.quad) }),
              withTiming(0, { duration: 240, easing: Easing.in(Easing.quad) }),
            ),
            -1,
          )
        : withSpring(0, spring),
    );
  }, [mood, reduceMotion, smile, open, happyEyes, sad, raise, tilt, cheeks, lookX, lookY, thinking, armsUp, talk, wave, bounce]);

  // ---- Animated styles & props ----
  const scale = size / 120;
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (-5 * float.get() + bounce.get()) * scale },
      { rotate: `${tilt.get()}deg` },
      { scale: 1 + float.get() * 0.025 },
    ],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + float.get() * 0.25 + happyEyes.get() * 0.2,
    transform: [{ scale: 0.95 + float.get() * 0.08 }],
  }));

  const leftArm = useAnimatedProps(() => ({ d: armPath(27, 74, 125 - armsUp.get() * 245) }));
  const rightArm = useAnimatedProps(() => ({
    d: armPath(93, 74, 55 + armsUp.get() * -175 + wave.get() * -110 + (wave.get() > 0 ? -20 : 0)),
  }));

  const leftEye = useAnimatedProps(() => ({ ry: 10.5 * blink.get(), opacity: 1 - happyEyes.get() }));
  const rightEye = useAnimatedProps(() => ({ ry: 10.5 * blink.get(), opacity: 1 - happyEyes.get() }));
  const pupilShift = () => {
    'worklet';
    return (lookX.get() + glance.get() * (1 - thinking.get())) * 3.6;
  };
  const pupilRest = () => {
    'worklet';
    return {
      cy: 61 + lookY.get() * 3.6,
      r: 4.8 * Math.min(1, blink.get() * 1.6),
      opacity: (blink.get() > 0.3 ? 1 : 0) * (1 - happyEyes.get()),
    };
  };
  const leftPupil = useAnimatedProps(() => ({ cx: 47 + pupilShift(), ...pupilRest() }));
  const rightPupil = useAnimatedProps(() => ({ cx: 73 + pupilShift(), ...pupilRest() }));

  const happyEyesProps = useAnimatedProps(() => ({ opacity: happyEyes.get() }));

  const brows = useAnimatedProps(() => {
    const s = sad.get();
    const r = raise.get();
    const lInner = 47 - s * 4 - r * 3;
    const lOuter = 49 + s * 2 - r * 5;
    const rInner = 47 - s * 4;
    const rOuter = 49 + s * 2;
    return {
      d: `M38,${lOuter} L54,${lInner} M66,${rInner} L82,${rOuter}`,
      opacity: Math.min(1, s + r) * 0.85,
    };
  });

  const mouth = useAnimatedProps(() => {
    const sm = smile.get();
    const o = Math.max(open.get(), talk.get() * 0.7);
    const y = 79;
    const lower = y + 8 * sm + 11 * o;
    const upper = y + 8 * sm * 0.35 - 2 * o;
    return { d: `M51,${y} Q60,${lower} 69,${y} Q60,${upper} 51,${y}Z` };
  });

  const cheekProps = useAnimatedProps(() => ({ opacity: cheeks.get() * 0.55 }));

  const sparkle = useAnimatedProps(() => ({ d: starPath(60, 15, 6 + twinkle.get() * 2.5) }));

  const orbitDot = (k: number) => {
    'worklet';
    const a = ((orbit.get() + k * 120) * Math.PI) / 180;
    return { cx: 60 + Math.cos(a) * 54, cy: 62 + Math.sin(a) * 16, opacity: thinking.get() * (0.55 + 0.45 * Math.sin(a)) };
  };
  const dot0 = useAnimatedProps(() => orbitDot(0));
  const dot1 = useAnimatedProps(() => orbitDot(1));
  const dot2 = useAnimatedProps(() => orbitDot(2));

  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel={`Nemo, ${mood}`}>
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <RadialGradient id="nemoGlow" cx="50%" cy="55%" r="50%">
              <Stop offset="0%" stopColor="#7fd8ff" stopOpacity={0.9} />
              <Stop offset="100%" stopColor="#7fd8ff" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={60} cy={64} r={58} fill="url(#nemoGlow)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, bodyStyle]}>
        <Svg width={size} height={size} viewBox="0 0 120 120">
          <Defs>
            <LinearGradient id="nemoBody" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
              <Stop offset="0%" stopColor="#5fe6ff" />
              <Stop offset="55%" stopColor="#3a6bff" />
              <Stop offset="100%" stopColor="#5a3dff" />
            </LinearGradient>
          </Defs>

          {/* thinking dots orbit behind */}
          <AnimatedCircle animatedProps={dot0} r={3.5} fill="#ffffff" cy={62} />
          <AnimatedCircle animatedProps={dot1} r={3} fill="#ffffff" cy={62} />
          <AnimatedCircle animatedProps={dot2} r={2.5} fill="#ffffff" cy={62} />

          {/* arms */}
          <AnimatedPath animatedProps={leftArm} stroke={ARM} strokeWidth={8} strokeLinecap="round" />
          <AnimatedPath animatedProps={rightArm} stroke={ARM} strokeWidth={8} strokeLinecap="round" />

          {/* sparkle antenna */}
          <Path d="M60,24 L60,30" stroke="#3a6bff" strokeWidth={3} strokeLinecap="round" />
          <AnimatedPath animatedProps={sparkle} fill="#ffe3a3" />

          {/* body */}
          <Circle cx={60} cy={64} r={40} fill="url(#nemoBody)" />
          <Ellipse cx={45} cy={44} rx={13} ry={7} fill="#ffffff" opacity={0.35} transform="rotate(-30 45 44)" />
          <Ellipse cx={76} cy={92} rx={14} ry={5} fill="#ffffff" opacity={0.08} />

          {/* cheeks */}
          <AnimatedEllipse animatedProps={cheekProps} cx={36} cy={73} rx={6.5} ry={3.5} fill="#ff8fb1" />
          <AnimatedEllipse animatedProps={cheekProps} cx={84} cy={73} rx={6.5} ry={3.5} fill="#ff8fb1" />

          {/* eyes */}
          <AnimatedEllipse animatedProps={leftEye} cx={47} cy={60} rx={9} fill="#ffffff" />
          <AnimatedEllipse animatedProps={rightEye} cx={73} cy={60} rx={9} fill="#ffffff" />
          <AnimatedCircle animatedProps={leftPupil} fill={INK} />
          <AnimatedCircle animatedProps={rightPupil} fill={INK} />
          <AnimatedPath
            animatedProps={happyEyesProps}
            d="M39,63 Q47,53 55,63 M65,63 Q73,53 81,63"
            stroke={INK}
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="none"
          />

          {/* brows */}
          <AnimatedPath animatedProps={brows} stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />

          {/* mouth */}
          <AnimatedPath animatedProps={mouth} fill={INK} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}
