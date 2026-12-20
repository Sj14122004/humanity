import { router, useCanGoBack } from 'expo-router';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkyBackground } from '@/components/sky-background';
import { BottomTabInset } from '@/constants/theme';
import { cleanAmountInput, type Option } from '@/features/finance/profile';
import { makeStyles, useTheme } from '@/theme/theme';

/** Sky background, back button, title, scrolling content and a fixed bottom bar. */
export function SetupScreen({
  eyebrow,
  title,
  subtitle,
  children,
  bottom,
  onBack,
  scroll = true,
  tab = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  bottom?: ReactNode;
  onBack?: () => void;
  scroll?: boolean;
  /** Shown as a main tab: no back button, and room for the tab bar. */
  tab?: boolean;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const tabSpace = tab ? insets.bottom + BottomTabInset : 0;
  const canGoBack = useCanGoBack();
  const header = (
    <>
      <View style={styles.topRow}>
        {!tab && (onBack !== undefined || canGoBack) ? (
          <Pressable
            onPress={onBack ?? (() => router.back())}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>
        ) : (
          <View />
        )}
        {!!eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
      </View>
      <Animated.View entering={FadeInDown.duration(500)}>
        <Text style={styles.title}>{title}</Text>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </Animated.View>
    </>
  );

  return (
    <View style={styles.root}>
      <SkyBackground />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: 24 + tabSpace }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {header}
            <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.body}>
              {children}
            </Animated.View>
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, { paddingTop: insets.top + 8 }]}>
            {header}
            <View style={[styles.flex, styles.body]}>{children}</View>
          </View>
        )}
        {!!bottom && <View style={[styles.bottom, { paddingBottom: tab ? tabSpace + 12 : insets.bottom + 12 }]}>{bottom}</View>}
      </KeyboardAvoidingView>
    </View>
  );
}

/** A titled group of fields. */
export function Question({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.question}>
      <Text style={styles.label}>{label}</Text>
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
      {children}
    </View>
  );
}

/** Tappable chips: pick one (`value`) or several (`values`). */
export function Chips<T extends string>({
  options,
  value,
  values,
  onSelect,
  columns,
}: {
  options: readonly Option<T>[];
  value?: T | null;
  values?: readonly T[];
  onSelect: (id: T) => void;
  /** Lay chips out as full-width rows instead of wrapping. */
  columns?: 1;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.chips, columns === 1 && styles.chipsColumn]}>
      {options.map((o) => {
        const selected = values ? values.includes(o.id) : value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onSelect(o.id)}
            accessibilityRole={values ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => [
              styles.chip,
              columns === 1 && styles.chipRow,
              selected && styles.chipSelected,
              pressed && styles.pressed,
            ]}>
            {!!o.emoji && <Text style={styles.chipEmoji}>{o.emoji}</Text>}
            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{o.label}</Text>
            {columns === 1 && selected && <Text style={styles.check}>✓</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Amount input with a currency prefix. */
export function MoneyField({
  value,
  onChange,
  currency,
  placeholder = '0',
  label,
  emoji,
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  placeholder?: string;
  /** Shown on the left, for compact list rows (e.g. expenses). */
  label?: string;
  emoji?: string;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const input = (
    <View style={[styles.money, !!label && styles.moneyCompact]}>
      <Text style={styles.currency}>{currency}</Text>
      <TextInput
        value={value}
        onChangeText={(t) => onChange(cleanAmountInput(t))}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={c.placeholder}
        keyboardAppearance={c.scheme}
        style={styles.moneyInput}
        accessibilityLabel={label}
      />
    </View>
  );
  if (!label) return input;
  return (
    <View style={styles.moneyRow}>
      {!!emoji && <Text style={styles.rowEmoji}>{emoji}</Text>}
      <Text style={styles.rowLabel} numberOfLines={2}>
        {label}
      </Text>
      {input}
    </View>
  );
}

/** A frosted card. */
export function GlassCard({ children, style }: { children: ReactNode; style?: object }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Secondary (outlined, glass) pill button. */
export function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

export function Banner({ text, tone = 'info' }: { text: string; tone?: 'info' | 'error' | 'success' }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.banner, tone === 'error' && styles.bannerError, tone === 'success' && styles.bannerSuccess]}>
      <Text style={[styles.bannerText, tone === 'error' && { color: c.error }]}>{text}</Text>
    </View>
  );
}

export const currencySymbol = (code: string) =>
  ({ USD: '$', EUR: '€', GBP: '£', INR: '₹', CAD: '$', AUD: '$', JPY: '¥' })[code] ?? code;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  body: { marginTop: 22, gap: 22 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    minHeight: 44,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { color: c.text, fontSize: 30, lineHeight: 32, marginTop: -3, marginLeft: -2 },
  eyebrow: { color: c.muted, fontSize: 14, fontWeight: '600' },
  title: { color: c.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { marginTop: 8, color: c.muted, fontSize: 15, lineHeight: 22 },
  question: { gap: 10 },
  label: { color: c.text, fontSize: 16, fontWeight: '600' },
  hint: { color: c.muted, fontSize: 13, marginTop: -4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipsColumn: { flexDirection: 'column' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  chipRow: { height: 52, borderRadius: 16, paddingHorizontal: 16 },
  chipSelected: { backgroundColor: c.ink, borderColor: c.ink },
  chipEmoji: { fontSize: 16 },
  chipText: { color: c.text, fontSize: 15, fontWeight: '500', flexShrink: 1 },
  chipTextSelected: { color: c.onInk },
  check: { marginLeft: 'auto', color: c.onInk, fontSize: 16, fontWeight: '700' },
  money: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  moneyCompact: { height: 46, width: 130, paddingHorizontal: 12, borderRadius: 14 },
  currency: { color: c.muted, fontSize: 17, fontWeight: '600', marginRight: 6 },
  moneyInput: { flex: 1, height: '100%', color: c.text, fontSize: 18, fontWeight: '600' },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  rowEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  rowLabel: { flex: 1, color: c.text, fontSize: 15, fontWeight: '500' },
  card: {
    padding: 16,
    gap: 12,
    borderRadius: 24,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.paper(0.85),
  },
  secondary: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  secondaryText: { color: c.text, fontSize: 16, fontWeight: '600' },
  banner: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: c.paper(0.7),
  },
  bannerError: { backgroundColor: c.errorBg },
  bannerSuccess: { backgroundColor: c.successBg },
  bannerText: { color: c.text, fontSize: 14, lineHeight: 20 },
  bottom: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
    backgroundColor: c.bar,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tint(0.08),
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
}));
